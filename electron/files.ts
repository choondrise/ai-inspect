import { randomUUID, createHash } from 'node:crypto';
import { lstat, open, opendir, link, unlink } from 'node:fs/promises';
import { basename, join, dirname, extname } from 'node:path';
import type { FileChoice, Role, Selections } from '../src/desktop/contract';
import { Problem } from './network';
export const extension = { workbook: '.xlsx', previous: '.docx' };
export type Selected = FileChoice & { path: string; size: number; ino: number; role: Role };
export async function inspectFile(path: string, role: Role): Promise<Selected> {
  const stat = await lstat(path);
  const name = basename(path);
  if (
    !stat.isFile() ||
    !stat.size ||
    name.startsWith('~$') ||
    name.length > 255 ||
    extname(path).toLowerCase() !== extension[role]
  )
    throw new Problem('Select a nonempty ' + extension[role] + ' file.');
  return {
    path,
    name,
    role,
    id: randomUUID(),
    modified: stat.mtimeMs,
    size: stat.size,
    ino: stat.ino,
  };
}
export function display({ name, modified, id }: Selected): FileChoice {
  return { name, modified, id };
}
export class Choices {
  private readonly files = new Map<Role, Selected>();
  clear() {
    this.files.clear();
  }
  set(file: Selected) {
    this.files.set(file.role, file);
    return { [file.role]: display(file) };
  }
  get(role: Role, id: string) {
    const file = this.files.get(role);
    if (!file || file.id !== id) throw new Problem('Select both files again.');
    return file;
  }
  async latest(folder: string) {
    this.clear();
    const current = new Map<Role, Selected>();
    const ties = new Set<Role>();
    for await (const entry of await opendir(folder)) {
      if (!entry.isFile() || entry.name.startsWith('~$')) continue;
      const suffix = extname(entry.name).toLowerCase();
      const role = suffix === '.xlsx' ? 'workbook' : suffix === '.docx' ? 'previous' : null;
      if (!role) continue;
      const file = await inspectFile(join(folder, entry.name), role);
      const prior = current.get(role);
      if (!prior || prior.modified < file.modified) {
        current.set(role, file);
        ties.delete(role);
      } else if (prior.modified === file.modified) ties.add(role);
    }
    if (ties.size)
      throw new Problem('Files share the newest modification time. Choose files manually.');
    const files: Selections = {};
    for (const file of current.values()) Object.assign(files, this.set(file));
    return files;
  }
}
export async function readSelected(
  file: Selected,
  signal: AbortSignal,
  chunkSize: number,
  onChunk?: (data: Buffer, offset: number) => Promise<void>,
) {
  const handle = await open(file.path, 'r');
  try {
    const verify = async () => {
      const stat = await handle.stat();
      if (
        !stat.isFile() ||
        stat.size !== file.size ||
        stat.mtimeMs !== file.modified ||
        stat.ino !== file.ino ||
        (await lstat(file.path)).isSymbolicLink()
      )
        throw new Problem('An input changed. Select it again.');
    };
    await verify();
    const hash = createHash('sha256');
    let offset = 0;
    for await (const part of handle.createReadStream({
      autoClose: false,
      highWaterMark: chunkSize,
      signal,
      end: file.size - 1,
    })) {
      const bytes = part as Buffer;
      hash.update(bytes);
      await onChunk?.(bytes, offset);
      offset += bytes.length;
    }
    await verify();
    if (offset !== file.size) throw new Problem('Incomplete file. Select it again.');
    return hash.digest('hex');
  } finally {
    await handle.close();
  }
}
export async function saveVerified(
  path: string,
  expected: { size: number; sha256: string },
  download: (receive: (chunk: Buffer) => Promise<void>) => Promise<unknown>,
) {
  if (!path.toLowerCase().endsWith('.docx'))
    throw new Problem('Use a Word document name ending in .docx.');
  const temp = join(dirname(path), '.' + randomUUID() + '.part');
  const handle = await open(temp, 'wx', 0o600);
  try {
    const hash = createHash('sha256');
    let size = 0;
    await download(async (bytes) => {
      size += bytes.length;
      if (size > expected.size) throw new Problem('Unexpected download size.');
      hash.update(bytes);
      await handle.writeFile(bytes);
    });
    if (size !== expected.size || hash.digest('hex') !== expected.sha256)
      throw new Problem('Download verification failed. Save again.');
    await handle.sync();
    await handle.close();
    await link(temp, path);
  } finally {
    await handle.close();
    await unlink(temp);
  }
}
