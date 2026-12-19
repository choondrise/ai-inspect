import { exampleMatches } from '../src/features/workflows/exampleMatches';
import { dialogText } from './dialogLanguage';
import type { OutputFolders } from './folders';
import { dialog, type BrowserWindow } from 'electron';
import { randomUUID } from 'node:crypto';
import { lstat } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { zipSync } from 'fflate';
import { suggestFiles, display, saveVerified, type LocalFile } from './files';
import { digest, Problem } from './network';
import type { Reports } from './report';
import type { Input, Result } from './jobs';
import type { Reply } from '../src/desktop/contract';
const formats = ['xlsx', 'xls', 'xlsm', 'doc', 'docx', 'pdf', 'txt', 'jpg', 'jpeg', 'png'];
export class Documents {
  private files = new Map<string, LocalFile>();
  constructor(
    private win: BrowserWindow,
    private jobs: Reports,
    private outputs: OutputFolders,
  ) {}
  async suggest(folder: string, slots: { name: string }[]) {
    const files = await suggestFiles(folder, slots);
    for (const file of files) this.files.set(file.id, file);
    return files.map(display);
  }
  async pick(multiple: boolean) {
    const { filePaths } = await dialog.showOpenDialog(this.win, {
      title: dialogText(this.win, 'Choose documents'),
      properties: multiple ? ['openFile', 'multiSelections'] : ['openFile'],
      filters: [{ name: dialogText(this.win, 'Documents'), extensions: formats }],
    });
    if (filePaths.length > 128) throw new Problem('Select up to 128 files at once.');
    const picked = [];
    for (const path of filePaths) {
      const stat = await lstat(path),
        name = basename(path);
      if (
        !stat.isFile() ||
        !stat.size ||
        name.length > 255 ||
        name.startsWith('~$') ||
        !formats.includes(extname(name).slice(1).toLowerCase())
      )
        throw new Problem('Choose supported, nonempty documents.');
      const file = {
        id: randomUUID(),
        path,
        name,
        size: stat.size,
        modified: stat.mtimeMs,
        ino: stat.ino,
      };
      this.files.set(file.id, file);
      picked.push(display(file));
    }
    return { picked };
  }
  inputs(ids: string[], slots?: { name: string }[], prefix = 'input') {
    if (slots && slots.length !== ids.length) throw new Problem('Choose a file for each role.');
    return ids.map((id, i) => {
      const file = this.files.get(id);
      if (!file) throw new Problem('Choose the files again.');
      const suffix = extname(file.name).toLowerCase();
      const slot = slots?.[i];
      if (slot && extname(slot.name).toLowerCase() !== suffix)
        throw new Problem('Choose a ' + extname(slot.name) + ' file for ' + slot.name + '.');
      return {
        file,
        name:
          prefix === 'input' && slot
            ? slot.name
            : prefix + '_' + String(i + 1).padStart(2, '0') + suffix,
      };
    });
  }
  async references(ids: (string | null)[], outputs: string[], job: Result): Promise<Input[]> {
    if (ids.length !== outputs.length) throw new Problem('Match each output to a reference.');
    if (ids.every((id) => id !== null))
      return this.inputs(
        ids,
        outputs.map((name) => ({ name })),
        'reference',
      );
    if (job.outputs.reduce((sum, o) => sum + o.size, 0) > 24 * 1024 * 1024)
      throw new Problem('Examples exceed the workflow size limit.');
    return this.jobs.operation('downloading', async (signal) => {
      const references: Input[] = [];
      const examples = exampleMatches(
        outputs,
        job.outputs.map((o) => o.name),
      );
      for (const [i, id] of ids.entries()) {
        const name = outputs[i]!;
        const internal =
          'reference_' + (i + 1).toString().padStart(2, '0') + extname(name).toLowerCase();
        if (id !== null) {
          const selected = this.inputs([id], [{ name }], 'reference')[0]!;
          references.push({ ...selected, name: internal });
          continue;
        }
        const index = job.outputs.findIndex((o) => o.name === examples.get(name));
        const item = job.outputs[index];
        if (!item) throw new Problem('Choose a reference for ' + name + '.');
        const parts: Buffer[] = [];
        await this.jobs.receive(job, index, signal, (chunk) => {
          parts.push(chunk);
          return Promise.resolve();
        });
        const bytes = Buffer.concat(parts);
        if (bytes.length !== item.size || digest(bytes) !== item.sha256)
          throw new Problem('Example verification failed.');
        references.push({ name: internal, file: { name, size: item.size, bytes } });
      }
      return references;
    });
  }
  async download(job: Result, index?: number, archive = false, workflow?: string): Promise<Reply> {
    if (!job.outputs.length) throw new Problem('No files available.');
    if (index !== undefined || archive) {
      const item = index === undefined ? undefined : job.outputs[index];
      if (!archive && !item) throw new Problem('Unknown file.');
      const name = archive ? 'Examples.zip' : item!.name;
      const { filePath } = await dialog.showSaveDialog(this.win, {
        title: dialogText(this.win, 'Save as'),
        defaultPath: join(await this.outputs.start(workflow), name),
        filters: [{ name: dialogText(this.win, 'Result'), extensions: [extname(name).slice(1)] }],
      });
      if (!filePath) return {};
      if (archive) await this.archive(job, filePath);
      else await this.jobs.download(job, index!, filePath);
      const remembered = await this.outputs.remember(workflow, dirname(filePath));
      return {
        saved: true,
        notice: remembered ? 'Document saved.' : 'Saved, but the folder could not be remembered.',
      };
    }
    const folder = (
      await dialog.showOpenDialog(this.win, {
        title: dialogText(this.win, 'Choose folder'),
        defaultPath: await this.outputs.start(workflow),
        properties: ['openDirectory'],
      })
    ).filePaths[0];
    if (!folder) return {};
    const saved: string[] = [],
      failed: string[] = [];
    for (const [i, out] of job.outputs.entries()) {
      try {
        await this.jobs.download(job, i, join(folder, out.name));
        saved.push(out.name);
      } catch (error) {
        failed.push(out.name);
        if (error instanceof Problem) break;
      }
    }
    if (saved.length === job.outputs.length && !(await this.outputs.remember(workflow, folder)))
      return { saved: true, notice: 'Saved, but the folder could not be remembered.' };
    return {
      saved: saved.length === job.outputs.length,
      notice:
        'Saved ' +
        saved.length +
        ' of ' +
        job.outputs.length +
        '. ' +
        (failed.length
          ? 'Not saved: ' +
            job.outputs
              .filter((o) => !saved.includes(o.name))
              .map((o) => o.name)
              .join(', ')
          : ''),
    };
  }
  private async archive(job: Result, path: string) {
    if (job.outputs.reduce((sum, o) => sum + o.size, 0) > 24 * 1024 * 1024)
      throw new Problem('Archive exceeds the workflow size limit.');
    await this.jobs.operation('downloading', async (signal) => {
      const entries: Record<string, Uint8Array> = {};
      for (const [i, out] of job.outputs.entries()) {
        const parts: Buffer[] = [];
        await this.jobs.receive(job, i, signal, (chunk) => {
          parts.push(chunk);
          return Promise.resolve();
        });
        const bytes = Buffer.concat(parts);
        if (bytes.length !== out.size || digest(bytes) !== out.sha256)
          throw new Problem('Archive verification failed.');
        entries[out.name] = bytes;
      }
      const data = Buffer.from(zipSync(entries, { level: 0 }));
      await saveVerified(
        path,
        { size: data.length, sha256: digest(data) },
        (write) => write(data),
        '.zip',
      );
    });
  }
}
