import { lstat } from 'node:fs/promises';
import { Transfers } from './transfers';
import { randomUUID } from 'node:crypto';
import { VisualCache, memoryPressure } from './visualCache';
import { basename, extname } from 'node:path';
import {
  visualPreview,
  type Reply,
  type VisualFailure,
  type VisualFile,
} from '../src/desktop/contract';
import type { Operation } from '../src/desktop/workflow';
import { inspectFile, readSelected } from './files';
import { digest, Problem, PreviewProblem, transportFailure, ConnectionProblem } from './network';
import type { Reports } from './report';
import type { Result } from './jobs';

const maxSetBytes = 256 * 1024 * 1024;
const maxPreviewBytes = 32 * 1024 * 1024;
type Snapshot = { name: string; bytes: Buffer; previewSize: number };
const maxBytes = 24 * 1024 * 1024;
type Run = Extract<Operation, { kind: 'visualRun' }>;

// Visual inputs and results deliberately never enter authoring history or trial registries.
export class VisualSession {
  private inputs = new Map<string, Snapshot>();
  private question?: { id: string; questionId: string; files: string[] };
  private result?: Result;
  private outputs = new Set<string>();
  private fetched = new Set<string>();
  private approved = false;
  private epoch = 0;
  constructor(
    private jobs: Reports,
    private choose: () => Promise<string[]>,
    private cache = new VisualCache(),
  ) {}
  discard(files: string[]) {
    this.epoch++;
    this.approved = false;
    delete this.question;
    delete this.result;
    for (const id of this.outputs) this.cache.remove(id);
    this.outputs.clear();
    this.fetched.clear();
    for (const id of files) {
      this.inputs.delete(id);
      this.cache.remove(id);
    }
  }
  clear() {
    this.discard([...this.inputs.keys()]);
    this.cache.clear();
  }
  private diagnostics(failedCount = 0) {
    return {
      inputCount: this.inputs.size,
      outputCount: this.outputs.size,
      failedCount,
      ...this.cache.diagnostics(),
    };
  }
  // Serialize decryptions independently of the network queue. A concurrent picker
  // may leave an older input intact, so re-check identity rather than batch epoch.
  private pendingRead: Promise<void> = Promise.resolve();
  preview(id: string): Promise<Reply> {
    const read = this.pendingRead.then(() => this.fetchPreview(id));
    this.pendingRead = read.then(
      () => undefined,
      () => undefined,
    );
    return read;
  }
  private async fetchPreview(id: string): Promise<Reply> {
    if (!this.inputs.has(id) && !this.outputs.has(id))
      throw new Problem('Preview no longer available.');
    const preview = await this.cache.read(id).catch((error: unknown) => {
      if (this.outputs.has(id)) {
        this.approved = false;
        this.fetched.delete(id);
      }
      throw error;
    });
    if (!this.inputs.has(id) && !this.outputs.has(id))
      throw new Problem('Preview no longer available.');
    if (this.outputs.has(id)) this.fetched.add(id);
    return { preview, memoryPressure: memoryPressure(), visualDiagnostics: this.diagnostics() };
  }
  private check(epoch: number) {
    if (epoch !== this.epoch) throw new Problem('Visual processing session changed.');
  }
  private async convert(
    name: string,
    bytes: Buffer,
    signal: AbortSignal,
    used: number,
    sent?: (bytes: number) => void,
  ) {
    const extension = extname(name).slice(1).toLowerCase();
    const response = await this.jobs.api.call('/v1/visual-preview/' + extension, {
      method: 'POST',
      body: bytes,
      ...(sent ? { sent } : {}),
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
      throw new PreviewProblem('invalid', 'Invalid document preview from the server.');
    const size = Buffer.byteLength(preview.data.data);
    if (size > maxPreviewBytes) throw new PreviewProblem('size', 'Preview exceeds 32 MiB.');
    if (used + size > maxSetBytes)
      throw new PreviewProblem('limit', 'Document previews exceed 256 MiB combined.');
    return { preview: preview.data, size };
  }
  async pick(): Promise<Reply> {
    const epoch = this.epoch;
    const paths = await this.choose();
    this.check(epoch);
    if (!paths.length) return { visualFiles: [] };
    if (paths.length > 128) throw new Problem('Select up to 128 files.');
    const prior = Array.from(this.inputs.values());
    let size = prior.reduce((sum, f) => sum + f.bytes.byteLength, 0);
    let used = prior.reduce((sum, f) => sum + f.previewSize, 0);
    const snapshots = new Map<string, Snapshot>();
    const visualFiles: VisualFile[] = [];
    const visualFailures: VisualFailure[] = [];
    try {
      await this.jobs.operation('uploading', async (signal) => {
        const transfers = new Transfers(
          this.jobs,
          false,
          await Promise.all(
            paths.map(async (path) => ({
              name: basename(path),
              size: await lstat(path).then(
                (s) => (s.isFile() && s.size <= maxBytes ? s.size : 0),
                () => 0,
              ),
            })),
          ),
        );
        for (const [index, path] of paths.entries()) {
          transfers.update(index, 'reading');
          this.check(epoch);
          signal.throwIfAborted();
          const start = performance.now();
          let reason: VisualFailure['reason'] = 'read';
          let rawSize = 0;
          try {
            if (this.inputs.size + snapshots.size >= 128)
              throw new PreviewProblem('limit', 'Select up to 128 files.');
            const file = await (
              /\.xls[xm]?$/i.test(path)
                ? inspectFile(path, 'workbook', ['.xls', '.xlsm', '.xlsx'])
                : inspectFile(path, 'previous')
            ).catch((error: unknown) => {
              if (error instanceof Problem)
                throw new PreviewProblem('invalid', 'Unsupported file.');
              throw error;
            });
            rawSize = file.size;
            if (size + file.size > maxBytes)
              throw new PreviewProblem('size', 'Visual processing inputs exceed 24 MiB.');
            const bytes = Buffer.alloc(file.size);
            await readSelected(file, signal, 1024 * 1024, (chunk, offset) => {
              bytes.set(chunk, offset);
              return Promise.resolve();
            });
            this.check(epoch);
            reason = 'unavailable';
            const converted = await this.convert(file.name, bytes, signal, used, (n) =>
              transfers.update(index, n === bytes.length ? 'preparing' : 'sending', n),
            );
            this.check(epoch);
            reason = 'read';
            await this.cache.store(file.id, converted.preview);
            transfers.update(index, 'done');
            snapshots.set(file.id, { name: file.name, bytes, previewSize: converted.size });
            used += converted.size;
            size += file.size;
            visualFiles.push({
              id: file.id,
              name: file.name,
              format: converted.preview.format,
              bytes: converted.size,
            });
          } catch (error) {
            signal.throwIfAborted();
            this.check(epoch);
            if (error instanceof PreviewProblem) reason = error.reason;
            transfers.update(index, 'failed', transfers.files[index]!.bytes);
            this.cache.log('input', reason, rawSize, start);
            visualFailures.push({ name: basename(path), reason });
          }
        }
        signal.throwIfAborted();
      });
      this.check(epoch);
    } catch (error) {
      for (const id of snapshots.keys()) this.cache.remove(id);
      throw error;
    }
    if (snapshots.size) this.discard([]);
    for (const [id, snapshot] of snapshots) this.inputs.set(id, snapshot);
    return {
      visualFiles,
      visualFailures,
      visualDiagnostics: this.diagnostics(visualFailures.length),
    };
  }
  async run(op: Run): Promise<Reply> {
    const prior = this.question;
    if (
      op.parent &&
      (!prior ||
        prior.id !== op.parent ||
        prior.questionId !== op.questionId ||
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
    let job;
    try {
      job = await this.jobs.submit(
        op.parent && prior
          ? { reply: prior.id, questionId: prior.questionId, answer: op.message }
          : { inputs, script: JSON.stringify({ kind: 'document-prompt-v1', prompt: op.message }) },
      );
    } catch (error) {
      // A reply may already have reached the broker. Keep its exact identity for
      // explicit idempotent retry only. Never replay a cancelled or discarded turn.
      this.check(epoch);
      const busy = error instanceof ConnectionProblem && error.connection === 'busy';
      if (op.parent && prior && (busy || transportFailure(error))) {
        this.question = prior;
        return {
          retryClarification: true,
          connection: busy ? 'busy' : 'offline',
          error: busy ? 'Another workflow is running.' : 'Connection failed.',
        };
      }
      throw error;
    }
    this.check(epoch);
    const { id, status } = job;
    if ('question' in job) {
      this.question = { id, files: op.files, questionId: job.question.id };
      return {
        execution: {
          id,
          outputs: [],
          summary: job.question.question,
          question: job.question.id,
          ...(job.question.questions ? { questions: job.question.questions } : {}),
        },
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
    const visualFiles: VisualFile[] = [];
    let sourceSize = 0,
      started = performance.now();
    try {
      await this.jobs.operation('downloading', async (signal) => {
        let used = 0;
        for (const [index, item] of job.outputs.entries()) {
          this.check(epoch);
          started = performance.now();
          sourceSize = item.size;
          const parts: Buffer[] = [];
          await this.jobs.receive(job, index, signal, (chunk) => {
            parts.push(chunk);
            return Promise.resolve();
          });
          const bytes = Buffer.concat(parts);
          if (bytes.length !== item.size || digest(bytes) !== item.sha256)
            throw new PreviewProblem('invalid', 'Result verification failed.');
          this.check(epoch);
          const { preview, size } = await this.convert(item.name, bytes, signal, used);
          this.check(epoch);
          const id = randomUUID();
          await this.cache.store(id, preview);
          used += size;
          visualFiles.push({ id, name: item.name, format: preview.format, bytes: size });
        }
        signal.throwIfAborted();
      });
      this.check(epoch);
    } catch (error) {
      for (const f of visualFiles) this.cache.remove(f.id);
      if (epoch === this.epoch && !(error instanceof Error && error.name === 'AbortError'))
        this.cache.log(
          'output',
          error instanceof PreviewProblem ? error.reason : 'unavailable',
          sourceSize,
          started,
        );
      throw error;
    }
    this.outputs = new Set(visualFiles.map((f) => f.id));
    this.result = job;
    return {
      execution: {
        id,
        outputs: job.outputs.map((item) => item.name),
        summary: job.validation?.summary ?? 'Files ready',
      },
      status,
      visualFiles,
      visualDiagnostics: this.diagnostics(),
    };
  }
  approve(id: string) {
    if (this.result?.id !== id || this.fetched.size !== this.outputs.size)
      throw new Problem('Review the current results first.');
    this.approved = true;
  }
  approvedResult(id: string) {
    if (this.result?.id !== id) return undefined;
    if (!this.approved) throw new Problem('Approve results before downloading.');
    return this.result;
  }
}
