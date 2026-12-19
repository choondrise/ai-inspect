import { randomUUID, createHash } from 'node:crypto';
import { lstat, open, opendir, link, unlink } from 'node:fs/promises';
import { basename, join, dirname, extname } from 'node:path';
import type { FileChoice, Role, Selections } from '../src/desktop/contract';
import { Problem } from './network';
export const extension = { workbook: '.xlsx', previous: '.docx' };
export type LocalFile = FileChoice & { path: string; size: number; ino: number };
export type Selected = LocalFile & { role: Role };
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
export function display({ name, modified, id }: LocalFile): FileChoice {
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
  async latest(folder: string, only?: Role) {
    if (only) this.files.delete(only);
    else this.clear();
    const current = new Map<Role, Selected>();
    const ties = new Set<Role>();
    for await (const entry of await opendir(folder)) {
      if (!entry.isFile() || entry.name.startsWith('~$')) continue;
      const suffix = extname(entry.name).toLowerCase();
      const role = suffix === '.xlsx' ? 'workbook' : suffix === '.docx' ? 'previous' : null;
      if (!role || (only && only !== role)) continue;
      const file = await inspectFile(join(folder, entry.name), role);
      const prior = current.get(role);
      if (!prior || prior.modified < file.modified) {
        current.set(role, file);
        ties.delete(role);
      } else if (prior.modified === file.modified) ties.add(role);
    }
    if (ties.size)
      throw new Problem('Files share the newest modification time. Choose files manually.');
    if (only && !current.has(only))
      throw new Problem('No matching ' + extension[only] + ' file. Choose files manually.');
    const files: Selections = {};
    for (const file of current.values()) Object.assign(files, this.set(file));
    return files;
  }
}
export async function readSelected(
  file: LocalFile,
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
  suffix = '.docx',
) {
  if (!path.toLowerCase().endsWith(suffix))
    throw new Problem('Use a file name ending in ' + suffix + '.');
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

export async function suggestFiles(
  folder: string,
  slots: { name: string }[],
): Promise<LocalFile[]> {
  const types = slots.map((slot) => extname(slot.name).toLowerCase());
  if (new Set(types).size !== types.length)
    throw new Problem(
      'Multiple inputs have the same file type. Choose files manually to confirm their roles.',
    );
  const latest = new Map<string, LocalFile>();
  const ties = new Set<string>();
  for await (const entry of await opendir(folder)) {
    if (!entry.isFile() || entry.name.startsWith('~$')) continue;
    const suffix = extname(entry.name).toLowerCase();
    if (!types.includes(suffix)) continue;
    const path = join(folder, entry.name);
    const stat = await lstat(path);
    if (!stat.isFile() || !stat.size || entry.name.length > 255)
      throw new Problem('Choose files manually. A matching document is unavailable.');
    const prior = latest.get(suffix);
    if (!prior || stat.mtimeMs > prior.modified) {
      latest.set(suffix, {
        path,
        id: randomUUID(),
        name: entry.name,
        modified: stat.mtimeMs,
        size: stat.size,
        ino: stat.ino,
      });
      ties.delete(suffix);
    } else if (stat.mtimeMs === prior.modified) ties.add(suffix);
  }
  if (ties.size)
    throw new Problem('Files share the newest modification time. Choose files manually.');
  return types.map((type) => {
    const file = latest.get(type);
    if (!file) throw new Problem('No matching ' + type + ' file. Choose files manually.');
    return file;
  });
}
