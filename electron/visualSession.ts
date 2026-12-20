import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import type { Reply, VisualFile } from '../src/desktop/contract';
import type { Operation } from '../src/desktop/workflow';
import { inspectFile, readSelected } from './files';
import { digest, Problem } from './network';
import type { Reports } from './report';
import type { Result } from './jobs';

const maxBytes = 24 * 1024 * 1024;
type Run = Extract<Operation, { kind: 'visualRun' }>;

// Visual inputs and results deliberately never enter authoring history or trial registries.
export class VisualSession {
  private inputs = new Map<string, VisualFile>();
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
  async pick(): Promise<Reply> {
    const epoch = this.epoch;
    const paths = await this.choose();
    this.check(epoch);
    if (!paths.length) return { visualFiles: [] };
    if (paths.length + this.inputs.size > 128) throw new Problem('Select up to 128 files.');
    let size = Array.from(this.inputs.values()).reduce((sum, f) => sum + f.bytes.byteLength, 0);
    const visualFiles: VisualFile[] = [];
    for (const path of paths) {
      const file = await (/\.xls[xm]?$/i.test(path)
        ? inspectFile(path, 'workbook', ['.xls', '.xlsm', '.xlsx'])
        : inspectFile(path, 'previous'));
      size += file.size;
      if (size > maxBytes) throw new Problem('Visual processing inputs exceed 24 MiB.');
      const bytes = new Uint8Array(file.size);
      await readSelected(file, new AbortController().signal, 1024 * 1024, (chunk, offset) => {
        bytes.set(chunk, offset);
        return Promise.resolve();
      });
      this.check(epoch);
      visualFiles.push({ id: file.id, name: file.name, bytes });
    }
    this.discard([]);
    // Snapshot once. Upload precisely what was previewed even if the original is later modified.
    for (const file of visualFiles) this.inputs.set(file.id, file);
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
      const bytes = Buffer.from(selected.bytes);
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
        previews.push({ id: randomUUID(), name: item.name, bytes: new Uint8Array(bytes) });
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
