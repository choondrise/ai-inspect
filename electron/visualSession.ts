import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { visualPreview, type Reply, type VisualFile } from '../src/desktop/contract';
import type { Operation } from '../src/desktop/workflow';
import { inspectFile, readSelected, type LocalFile } from './files';
import { digest, Problem } from './network';
import type { Reports } from './report';
import type { Result } from './jobs';

const maxPreviewBytes = 32 * 1024 * 1024;
type Snapshot = { name: string; bytes: Buffer; previewSize: number };
const maxBytes = 24 * 1024 * 1024;
type Run = Extract<Operation, { kind: 'visualRun' }>;

// Visual inputs and results deliberately never enter authoring history or trial registries.
export class VisualSession {
  private inputs = new Map<string, Snapshot>();
  private question?: { id: string; questionId: string; files: string[] };
  private result?: Result;
  private approved = false;
  private epoch = 0;
  constructor(
    private jobs: Reports,
    private choose: () => Promise<string[]>,
  ) {}
  discard(files: string[]) {
    this.epoch++;
    this.approved = false;
    delete this.question;
    delete this.result;
    for (const id of files) this.inputs.delete(id);
  }
  private check(epoch: number) {
    if (epoch !== this.epoch) throw new Problem('Visual processing session changed.');
  }
  private async convert(name: string, bytes: Buffer, signal: AbortSignal, used: number) {
    const extension = extname(name).slice(1).toLowerCase();
    const response = await this.jobs.api.call('/v1/visual-preview/' + extension, {
      method: 'POST',
      body: bytes,
      signal,
      max: maxPreviewBytes,
    });
    signal.throwIfAborted();
    const preview = visualPreview.safeParse(response);
    if (
      !preview.success ||
      preview.data.format !== (extension === 'docx' ? 'sfdt' : 'spreadsheet') ||
      !preview.data.data.trim()
    )
      throw new Problem('Invalid document preview from the server.');
    const size = Buffer.byteLength(preview.data.data);
    if (used + size > maxPreviewBytes)
      throw new Problem('Document previews exceed 32 MiB combined.');
    return { preview: preview.data, size };
  }
  async pick(): Promise<Reply> {
    const epoch = this.epoch;
    const paths = await this.choose();
    this.check(epoch);
    if (!paths.length) return { visualFiles: [] };
    if (paths.length + this.inputs.size > 128) throw new Problem('Select up to 128 files.');
    const prior = Array.from(this.inputs.values());
    let size = prior.reduce((sum, f) => sum + f.bytes.byteLength, 0);
    let used = prior.reduce((sum, f) => sum + f.previewSize, 0);
    const files: LocalFile[] = [];
    for (const path of paths) {
      const file = await (/\.xls[xm]?$/i.test(path)
        ? inspectFile(path, 'workbook', ['.xls', '.xlsm', '.xlsx'])
        : inspectFile(path, 'previous'));
      size += file.size;
      if (size > maxBytes) throw new Problem('Visual processing inputs exceed 24 MiB.');
      files.push(file);
    }
    const snapshots = new Map<string, Snapshot>();
    const visualFiles = await this.jobs.operation('uploading', async (signal) => {
      const previews: VisualFile[] = [];
      for (const file of files) {
        this.check(epoch);
        const bytes = Buffer.alloc(file.size);
        await readSelected(file, signal, 1024 * 1024, (chunk, offset) => {
          bytes.set(chunk, offset);
          return Promise.resolve();
        });
        this.check(epoch);
        const { id, name } = file;
        const { preview, size } = await this.convert(name, bytes, signal, used);
        used += size;
        snapshots.set(id, { name, bytes, previewSize: size });
        previews.push({ id, name, preview });
      }
      return previews;
    });
    this.check(epoch);
    this.discard([]);
    // Commit the batch only after every conversion succeeds. No raw bytes cross IPC.
    for (const [id, snapshot] of snapshots) this.inputs.set(id, snapshot);
    return { visualFiles };
  }
  async run(op: Run): Promise<Reply> {
    const prior = this.question;
    if (
      op.parent &&
      (!prior ||
        prior.id !== op.parent ||
        prior.files.length !== op.files.length ||
        op.files.some((id, i) => prior.files[i] !== id))
    )
      throw new Problem('Start visual processing again.');
    const inputs = op.files.map((id, i) => {
      const selected = this.inputs.get(id);
      if (!selected) throw new Problem('Choose the files again.');
      const bytes = selected.bytes;
      return {
        file: { name: selected.name, bytes, size: bytes.length },
        name: 'input_' + String(i + 1).padStart(2, '0') + extname(selected.name).toLowerCase(),
      };
    });
    this.discard([]);
    const epoch = this.epoch;
    const job = await this.jobs.submit(
      op.parent && prior
        ? { reply: prior.id, questionId: prior.questionId, answer: op.message }
        : { inputs, script: JSON.stringify({ kind: 'document-prompt-v1', prompt: op.message }) },
    );
    this.check(epoch);
    const { id, status } = job;
    if ('question' in job) {
      this.question = { id, files: op.files, questionId: job.question.id };
      return {
        execution: { id, outputs: [], summary: job.question.question, question: job.question.id },
        status,
      };
    }
    if (!job.outputs.length)
      throw new Problem('No documents were returned. Refine the instructions.');
    if (
      job.outputs.some((o) => !/\.(xls[xm]?|docx)$/i.test(o.name)) ||
      job.outputs.reduce((sum, o) => sum + o.size, 0) > maxBytes
    )
      throw new Problem(
        'Visual results must be DOCX, XLS, XLSM or XLSX files up to 24 MiB combined.',
      );
    const visualFiles = await this.jobs.operation('downloading', async (signal) => {
      const previews: VisualFile[] = [];
      let used = 0;
      for (const [index, item] of job.outputs.entries()) {
        this.check(epoch);
        const parts: Buffer[] = [];
        await this.jobs.receive(job, index, signal, (chunk) => {
          parts.push(chunk);
          return Promise.resolve();
        });
        const bytes = Buffer.concat(parts);
        if (bytes.length !== item.size || digest(bytes) !== item.sha256)
          throw new Problem('Result verification failed.');
        this.check(epoch);
        const { preview, size } = await this.convert(item.name, bytes, signal, used);
        used += size;
        previews.push({ id: randomUUID(), name: item.name, preview });
      }
      return previews;
    });
    this.check(epoch);
    this.result = job;
    return {
      execution: {
        id,
        outputs: job.outputs.map((item) => item.name),
        summary: job.validation?.summary ?? 'Files ready',
      },
      status,
      visualFiles,
    };
  }
  approve(id: string) {
    if (this.result?.id !== id) throw new Problem('Review the current results first.');
    this.approved = true;
  }
  approvedResult(id: string) {
    if (this.result?.id !== id) return undefined;
    if (!this.approved) throw new Problem('Approve results before downloading.');
    return this.result;
  }
}
