import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import {
  mkdirSync,
  rmSync,
  rmdirSync,
  readdirSync,
  appendFileSync,
  lstatSync,
  renameSync,
} from 'node:fs';
import { open, writeFile } from 'node:fs/promises';
import { freemem, totalmem } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import type { Reply, VisualFailure, VisualFile } from '../src/desktop/contract';
import { Problem } from './network';

type Preview = NonNullable<Reply['preview']>;
type Disk = { path: string; key: Buffer; iv: Buffer; tag: Buffer };
type Entry = { format: VisualFile['format']; size: number; storage: Buffer | Disk };
const prefix = 'visual-previews-';
const uuid = z.uuidv4();
const memoryBudget = 32 * 1024 * 1024;
export function memoryPressure() {
  const free = freemem();
  return free < 1024 ** 3 || free < totalmem() * 0.15;
}

// Called once after Electron obtains the single-instance lock. Never follow links
// or remove unrelated files if a directory was modified while the app was down.
export function cleanAbandonedPreviews(root: string) {
  try {
    for (const dir of readdirSync(root, { withFileTypes: true })) {
      if (
        !dir.isDirectory() ||
        !dir.name.startsWith(prefix) ||
        !uuid.safeParse(dir.name.slice(prefix.length)).success
      )
        continue;
      const folder = join(root, dir.name);
      for (const entry of readdirSync(folder, { withFileTypes: true }))
        if (entry.isFile() && uuid.safeParse(entry.name).success)
          rmSync(join(folder, entry.name), { force: true });
      if (!readdirSync(folder).length) rmdirSync(folder);
    }
  } catch {
    console.warn('Preview cleanup incomplete.');
  }
}

export class VisualCache {
  private entries = new Map<string, Entry>();
  private folder?: string;
  private resident = 0;
  private spilled = 0;
  constructor(
    private root?: string,
    private pressured = memoryPressure,
  ) {}
  diagnostics() {
    return { memoryBytes: this.resident, spillBytes: this.spilled };
  }
  log(
    phase: 'input' | 'output' | 'fetch',
    reason: VisualFailure['reason'],
    bytes: number,
    start: number,
  ) {
    if (!this.root) return;
    try {
      const path = join(this.root, 'visual-failures.jsonl');
      const line =
        JSON.stringify({
          time: new Date().toISOString(),
          phase,
          reason,
          bytes,
          elapsedMs: Math.round(performance.now() - start),
        }) + '\n';
      const stat = lstatSync(path, { throwIfNoEntry: false });
      if (stat && (!stat.isFile() || stat.nlink !== 1)) throw new Error();
      if (stat && stat.size + Buffer.byteLength(line) > 64 * 1024) renameSync(path, path + '.1');
      appendFileSync(path, line, { mode: 0o600 });
    } catch {
      console.warn('Preview diagnostic write failed.');
    }
  }
  private directory() {
    if (this.folder) return this.folder;
    if (!this.root) throw new Problem('Preview storage unavailable.');
    const path = join(this.root, prefix + randomUUID());
    mkdirSync(path, { mode: 0o700 });
    this.folder = path;
    return path;
  }
  private removeFile(path: string) {
    try {
      rmSync(path, { force: true });
    } catch {
      console.warn('Encrypted preview cleanup deferred.');
    }
  }
  private trim() {
    if (this.spilled || !this.folder) return;
    try {
      rmdirSync(this.folder);
      delete this.folder;
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') delete this.folder;
      else console.warn('Preview directory cleanup deferred.');
    }
  }
  async store(id: string, { data, format }: Preview) {
    const bytes = Buffer.from(data);
    if (this.resident + bytes.length <= memoryBudget && !this.pressured()) {
      this.entries.set(id, { format, size: bytes.length, storage: bytes });
      this.resident += bytes.length;
      return;
    }
    // Random identifiers only on disk. A per-file key lives in this process only.
    const path = join(this.directory(), randomUUID());
    const key = randomBytes(32);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(id));
    const body = cipher.update(bytes);
    cipher.final();
    const tag = cipher.getAuthTag();
    try {
      await writeFile(path, body, { mode: 0o600, flag: 'wx' });
    } catch {
      key.fill(0);
      this.removeFile(path);
      this.trim();
      throw new Problem('Cannot store the document preview.');
    }
    this.entries.set(id, { format, size: bytes.length, storage: { path, key, iv, tag } });
    this.spilled += bytes.length;
  }
  async read(id: string): Promise<Preview> {
    const entry = this.entries.get(id);
    if (!entry) throw new Problem('Preview no longer available.');
    const { format, size, storage } = entry;
    if (Buffer.isBuffer(storage)) return { format, data: storage.toString() };
    const started = performance.now();
    try {
      const handle = await open(storage.path, 'r');
      try {
        const stat = await handle.stat();
        if (!stat.isFile() || stat.size !== size) throw new Error();
        const ciphertext = Buffer.alloc(size);
        const { bytesRead } = await handle.read(ciphertext, 0, size, 0);
        if (bytesRead !== size || entry !== this.entries.get(id)) throw new Error();
        const decipher = createDecipheriv('aes-256-gcm', storage.key, storage.iv);
        decipher.setAAD(Buffer.from(id));
        decipher.setAuthTag(storage.tag);
        const data = decipher.update(ciphertext);
        decipher.final();
        return { format, data: data.toString() };
      } finally {
        await handle.close();
      }
    } catch {
      this.log('fetch', 'read', size, started);
      throw new Problem('Preview unavailable. Choose the document again.');
    }
  }
  remove(id: string) {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.entries.delete(id);
    if (Buffer.isBuffer(entry.storage)) {
      this.resident -= entry.size;
      entry.storage.fill(0);
    } else {
      this.spilled -= entry.size;
      entry.storage.key.fill(0);
      this.removeFile(entry.storage.path);
      this.trim();
    }
  }
  clear() {
    for (const id of this.entries.keys()) this.remove(id);
    this.trim();
  }
}
