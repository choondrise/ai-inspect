import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { Api, Problem, digest, limits, health } from './network';
import { readSelected, saveVerified, type Selected } from './files';
import type { Project, Status } from '../src/desktop/contract';

const hash = z.hash('sha256');
const result = z.object({
  id: z.uuid(),
  resultHash: hash,
  outputs: z.tuple([
    z.object({
      name: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}\.docx$/),
      sha256: hash,
      size: z
        .int()
        .positive()
        .max(128 * 1024 * 1024),
    }),
  ]),
});
type Result = z.infer<typeof result>;
const state = z.object({ id: z.uuid(), state: z.string() });
const unknownStatus =
  'Server status unknown. Refresh workflows and check the job before running again.';
export class Reports {
  status: Status = { stage: 'idle' };
  private controller?: AbortController;
  private ready: Result | undefined;
  constructor(private readonly api: Api) {}
  stop() {
    if (this.status.stage !== 'idle') {
      this.status = { stage: 'stopping' };
      this.controller?.abort();
    }
  }
  async run(project: Project, date: string, files: [Selected, Selected]) {
    if (this.status.stage !== 'idle') throw new Problem('An operation is already active.');
    this.ready = undefined;
    this.status = { stage: 'checking' };
    const { signal } = (this.controller = new AbortController());
    const requestKey = randomUUID();
    let id: string | undefined;
    let reserved = false,
      started = false;
    try {
      const server = health.parse(await this.api.call('/health', { signal }));
      if (server.activeJob) throw new Problem('Another workflow is running.');
      const caps = limits.parse(await this.api.call('/capabilities', { signal }));
      if (!caps.inspectionWorkflows.some((card) => card.project === project))
        throw new Problem('Refresh workflows. This project is unavailable.');
      const total = files[0].size + files[1].size;
      if (total > caps.availableInputBytes)
        throw new Problem('Insufficient server capacity for the selected files.');
      const script = JSON.stringify({
        kind: 'inspection-report-v1',
        project,
        date,
        workbook: 'book.xlsx',
        previous: 'template.docx',
      });
      const inputs = [];
      for (const file of files)
        inputs.push({
          name: file.role === 'workbook' ? 'book.xlsx' : 'template.docx',
          original: file.name,
          size: file.size,
          sha256: await readSelected(file, signal, caps.chunkBytes),
        });
      reserved = true;
      const job = z
        .object({
          id: z.uuid(),
          scriptHash: z.literal(digest(script)),
          state: z.literal('receiving'),
        })
        .parse(
          await this.api.call('/v2/uploads', { body: { requestKey, script, inputs }, signal }),
        );
      id = job.id;
      const base = '/v2/uploads/' + id;
      let sent = 0;
      this.status = { stage: 'uploading', percent: 0 };
      for (const [index, file] of files.entries()) {
        const item = inputs[index]!;
        const actual = await readSelected(file, signal, caps.chunkBytes, async (bytes, offset) => {
          z.object({ offset: z.literal(offset + bytes.length) }).parse(
            await this.api.call(base + '/files/' + item.name + '?offset=' + offset, {
              body: bytes,
              signal,
            }),
          );
          sent += bytes.length;
          this.status = { stage: 'uploading', percent: Math.floor((100 * sent) / total) };
        });
        if (actual !== item.sha256) throw new Problem('File contents changed. Reselect inputs.');
      }
      z.object({ id: z.literal(id), state: z.literal('uploaded') }).parse(
        await this.api.call(base + '/complete', { body: {}, signal }),
      );
      signal.throwIfAborted();
      this.status = { stage: 'running' };
      started = true;
      const path = '/jobs/' + id;
      try {
        await this.api.call(path + '/start', { body: { scriptHash: job.scriptHash }, signal });
      } catch {
        signal.throwIfAborted();
      }
      for (let attempt = 0; attempt < 1200; attempt++) {
        const data = await this.api.call(path, { signal }).catch(() => {
          throw new Problem(unknownStatus);
        });
        const current = state.parse(data);
        if (current.id !== id) throw new Problem(unknownStatus);
        if (current.state === 'ready' || current.state === 'approved') {
          const finished = result.parse(data);
          if (digest(JSON.stringify(finished.outputs)) !== finished.resultHash)
            throw new Problem('Invalid output manifest.');
          this.ready = finished;
          return finished.outputs[0].name;
        }
        if (current.state === 'uploaded') {
          started = false;
          throw new Problem('The job did not start. Refresh workflows.');
        }
        if (current.state !== 'running')
          throw new Problem(
            current.state === 'cancelled'
              ? 'Run cancelled.'
              : 'Report failed. Check the workbook, template and project.',
          );
        await delay(500, undefined, { signal });
      }
      throw new Problem(unknownStatus);
    } catch (error) {
      if (reserved && !started)
        await this.api.call('/v2/uploads/cancel', { body: { requestKey } }).catch(() => undefined);
      if (signal.aborted) {
        if (started && id) {
          const path = '/jobs/' + id;
          await this.api.call(path + '/cancel', { body: {} }).catch(() => undefined);
          for (let i = 0; i < 20; i++) {
            const check = state.safeParse(await this.api.call(path).catch(() => null));
            if (!check.success || check.data.id !== id) break;
            if (check.data.state === 'cancelled') throw new Problem('Run cancelled.');
            if (check.data.state !== 'running') break;
            await delay(500);
          }
          throw new Problem('Cancellation could not be confirmed. Refresh before running again.');
        }
        throw new Problem('Upload stopped.');
      }
      throw error;
    } finally {
      this.status = { stage: 'idle' };
    }
  }
  get filename() {
    return this.ready?.outputs[0].name;
  }
  async save(path: string) {
    const job = this.ready;
    if (!job || this.status.stage !== 'idle') throw new Problem('No result ready.');
    const { signal } = (this.controller = new AbortController());
    const output = job.outputs[0];
    this.status = { stage: 'downloading', percent: 0 };
    try {
      const base = '/jobs/' + job.id;
      await this.api.call(base + '/approve', { body: { resultHash: job.resultHash }, signal });
      let received = 0;
      await saveVerified(path, output, (write) =>
        this.api.call(base + '/artifacts/' + output.name, {
          signal,
          max: output.size,
          receive: async (data) => {
            await write(data);
            received += data.length;
            this.status = {
              stage: 'downloading',
              percent: Math.floor((received * 100) / output.size),
            };
          },
        }),
      );
    } catch (error) {
      if (signal.aborted) throw new Problem('Download stopped.');
      throw error;
    } finally {
      this.status = { stage: 'idle' };
    }
  }
}
