import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import {
  Api,
  Problem,
  digest,
  ConnectionProblem,
  transportFailure,
  TransportProblem,
  requireLimits,
  requireServer,
} from './network';
import { readSelected, type LocalFile } from './files';
import { updateProgress } from './jobProgress';
import { filename, visualQuestions } from '../src/desktop/workflow';
import type { Project, Status } from '../src/desktop/contract';

const hash = z.hash('sha256');
const identity = z.object({ id: z.uuid(), scriptHash: hash });
const state = z.object({
  id: z.uuid(),
  state: z.string(),
  failure: z.string().nullish(),
  progress: z.unknown().optional(),
});
// Older brokers send only question. Never require structured guidance to continue a turn.
const awaitingInput = z.object({
  conversation: z
    .array(
      z.object({
        id: z.uuid(),
        question: z.string().max(1500).trim().min(1),
        questions: z.unknown().optional(),
      }),
    )
    .min(1)
    .max(20),
});
const ready = z.object({
  id: z.uuid(),
  resultHash: hash,
  outputs: z
    .array(
      z.object({
        name: filename,
        sha256: hash,
        size: z
          .int()
          .positive()
          .max(128 * 1024 * 1024),
      }),
    )
    .max(64),
  validation: z.object({ summary: z.string().max(16000).optional() }).optional(),
  workflowCandidate: z.unknown().optional(),
});
export type Result = z.infer<typeof ready>;
type Example = { name: string; size: number; bytes: Buffer };
export type Input = { file: LocalFile | Example; name: string };
async function readInput(
  file: Input['file'],
  signal: AbortSignal,
  chunkSize: number,
  onChunk?: (data: Buffer, offset: number) => Promise<void>,
) {
  if (!('bytes' in file)) return readSelected(file, signal, chunkSize, onChunk);
  if (onChunk)
    for (let offset = 0; offset < file.size; offset += chunkSize) {
      signal.throwIfAborted();
      await onChunk(file.bytes.subarray(offset, offset + chunkSize), offset);
    }
  return digest(file.bytes);
}
export class LoginRequired extends Problem {
  readonly account = { state: 'signedOut' } as const;

  constructor() {
    super('Sign in to ChatGPT on the server to use authoring. Saved workflows remain available.');
  }
}
export class FailedRun extends Problem {
  constructor(readonly id: string) {
    super('Workflow failed. Check the files or start a repair.');
  }
}
type Start =
  | { repair: string; message: string }
  | {
      script: string;
      inputs: Input[];
      project?: Project;
      requiresComparison?: boolean;
      suite?: { inputCount: number; seen: Set<string> };
    }
  | { prepare: string; inputIndexes?: number[] | undefined }
  | { reply: string; questionId: string; answer: string }
  | { parent: string; parentResultHash: string; originalInputs?: true; message: string };
const isolationFailure =
  'The server could not confirm document isolation. Processing stopped. Contact the server operator.';
const failures = new Map([
  ['WorkflowRegressionFailed', 'The previous trial no longer matches. Refine the repair in chat.'],
  ['RepairInputsChanged', 'Select the unchanged files from the failed run.'],
  ['RepairUnavailable', 'The original trial is unavailable. Start a new workflow.'],
  ['WorkflowDefinitionChanged', 'Workflow changed. Refresh workflows.'],
  ['BuiltinBypassProbeFailed', isolationFailure],
  ['CanaryChanged', isolationFailure],
  ['IsolationCheckUnavailable', isolationFailure],
  ['WorkerOom', 'The isolated worker ran out of memory.'],

  [
    'RequiredModelUnavailable',
    'The required Codex model is unavailable for this account. Check server access.',
  ],
  ['ModelCatalogUnavailable', 'The server could not verify Codex access. Try again later.'],
  ['ModelCatalogChanged', 'Codex access changed. Check the connected account before retrying.'],
  [
    'RepeatedCandidate',
    'Preparation stopped because the same failing solution was proposed twice. Refine the workflow in chat.',
  ],
  [
    'WorkflowPreparationFailed',
    'The draft failed its checks after three attempts. Review the inputs and refine the workflow in chat.',
  ],
  ['HostMemoryReserve', 'The server needs more available memory. Try again later.'],
  ['HostReserveLost', 'Processing stopped to protect the server’s memory reserve.'],
  ['CommandTimeout', 'The document operation exceeded its time limit.'],
  ['MemoryError', 'The document operation exceeded its memory limit.'],
  ['PermissionError', 'The operation requested access outside its allowed scope.'],
  [
    'ServiceRestartedNoAutomaticRetry',
    'The server restarted. The task was interrupted and was not resubmitted.',
  ],
  [
    'SavedWorkflowFailed',
    'A workflow check failed. Review the input files and workflow requirements.',
  ],
]);
const unknownStatus =
  'Server status unknown. Refresh workflows and check the job before running again.';
export function verifyResult(data: unknown) {
  const result = ready.parse(data);
  if (
    new Set(result.outputs.map((x) => x.name.toLowerCase())).size !== result.outputs.length ||
    digest(JSON.stringify(result.outputs)) !== result.resultHash
  )
    throw new Problem('Invalid output manifest.');
  return result;
}
export class Jobs {
  trialCase: Status['trialCase'];
  failedCase: number | undefined;
  status: Status = { stage: 'idle' };
  private controller?: AbortController;
  constructor(readonly api: Api) {}
  stop() {
    if (this.status.stage !== 'idle') {
      this.status = { ...this.status, stage: 'stopping' };
      this.controller?.abort();
    }
  }
  async operation<T>(stage: Status['stage'] | Status, run: (signal: AbortSignal) => Promise<T>) {
    if (this.status.stage !== 'idle') throw new Problem('An operation is already active.');
    this.status = typeof stage === 'string' ? { stage } : stage;
    this.controller = new AbortController();
    try {
      return await run(this.controller.signal);
    } finally {
      this.status = { stage: 'idle' };
    }
  }
  private async reserve(
    start: Extract<Start, { script: string }>,
    requestKey: string,
    signal: AbortSignal,
  ) {
    const { script, inputs: files } = start;
    const caps = requireLimits(await this.api.call('/capabilities', { signal }));
    if (start.suite && caps.trialCasesVersion !== 1)
      throw new Problem('Multiple test cases unavailable. Refresh workflows.');
    if (start.requiresComparison && caps.comparisonVersion !== 1)
      throw new Problem('Comparison unavailable. Refresh workflows.');
    if (start.project && !caps.inspectionWorkflows.some((card) => card.project === start.project))
      throw new Problem('Refresh workflows. This project is unavailable.');
    if (
      caps.inputFormats &&
      files.some(
        (f) =>
          /\.xls[xm]?$/i.test(f.name) &&
          !caps.inputFormats?.includes(f.name.split('.').at(-1)!.toLowerCase()),
      )
    )
      throw new Problem('The server does not accept this Excel format.');
    const total = files.reduce((sum, x) => sum + x.file.size, 0);
    const available = start.project
      ? (caps.availableReportInputBytes ?? caps.availableInputBytes)
      : caps.availableInputBytes;
    // New brokers may reclaim expired files while reserving the manifest.
    // No document bytes are uploaded until that reservation succeeds.
    const canReclaim =
      caps.availableReportInputBytes !== undefined && caps.maxInputBytes !== undefined;
    if (caps.maxInputBytes !== undefined && total > caps.maxInputBytes)
      throw new Problem('These files exceed the server limit.');
    if (total > available && !canReclaim)
      throw new Problem('Insufficient server capacity for the selected files.');
    const inputs = [];
    for (const { file, name } of files)
      inputs.push({
        name,
        original: file.name,
        size: file.size,
        sha256: await readInput(file, signal, caps.chunkBytes),
      });
    if (start.suite) {
      // Reuse the verified upload manifest. References cannot turn repeated inputs into a new case.
      const key = inputs
        .slice(0, start.suite.inputCount)
        .map((item) => item.sha256)
        .join(',');
      if (start.suite.seen.has(key))
        throw new Problem('Use different input files for each test case.');
      start.suite.seen.add(key);
    }
    const body = { requestKey, script, inputs };
    if (!files.length)
      return identity
        .extend({ scriptHash: z.literal(digest(script)) })
        .parse(await this.api.call('/jobs', { body, signal }));
    const job = identity
      .extend({ scriptHash: z.literal(digest(script)), state: z.literal('receiving') })
      .parse(await this.api.call('/v2/uploads', { body, signal }));
    const base = '/v2/uploads/' + job.id;
    let sent = 0;
    signal.throwIfAborted();
    this.status = { stage: 'uploading', percent: 0 };
    for (const [index, { file }] of files.entries()) {
      const item = inputs[index]!;
      const actual = await readInput(file, signal, caps.chunkBytes, async (bytes, offset) => {
        z.object({ offset: z.literal(offset + bytes.length) }).parse(
          await this.api.call(base + '/files/' + item.name + '?offset=' + offset, {
            body: bytes,
            signal,
          }),
        );
        signal.throwIfAborted();
        sent += bytes.length;
        this.status = { stage: 'uploading', percent: Math.floor((100 * sent) / total) };
      });
      if (actual !== item.sha256) throw new Problem('File contents changed. Reselect inputs.');
    }
    z.object({ id: z.literal(job.id), state: z.literal('uploaded') }).parse(
      await this.api.call(base + '/complete', { body: {}, signal }),
    );
    return job;
  }
  private async cancel(id: string) {
    const path = '/jobs/' + id;
    await this.api.call(path + '/cancel', { body: {} }).catch(() => undefined);
    for (let i = 0; i < 20; i++) {
      const check = state.safeParse(await this.api.call(path).catch(() => null));
      if (!check.success || check.data.id !== id) break;
      if (check.data.state === 'cancelled') throw new Problem('Run cancelled.');
      if (['ready', 'approved'].includes(check.data.state))
        throw new Problem('The job finished before it could be stopped.');
      if (check.data.state !== 'running') break;
      await delay(500);
    }
    throw new Problem('Cancellation could not be confirmed. Refresh before running again.');
  }
  private async poll(id: string, signal: AbortSignal) {
    let offline = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      signal.throwIfAborted();
      try {
        return await this.api.call('/jobs/' + id, { signal, max: 4194304 });
      } catch (error) {
        offline = transportFailure(error);
        if (!(
          error instanceof Error &&
          'code' in error &&
          ['ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'EAI_AGAIN', 'ENETUNREACH'].includes(
            String(error.code),
          )
        ))
          break;
        if (attempt < 2) await delay(400 * (attempt + 1), undefined, { signal });
      }
    }
    if (offline) throw new TransportProblem(unknownStatus);
    throw new Problem(unknownStatus);
  }
  async submit(start: Start) {
    return this.operation('checking', async (signal) => {
      const server = requireServer(await this.api.call('/health', { signal }));
      signal.throwIfAborted();
      if (server.activeJob || server.signingIn)
        throw new ConnectionProblem('busy', server.revision);
      const requestKey = randomUUID();
      let runStartedAt = Date.now();
      let id: string | undefined,
        started = false;
      try {
        if ('reply' in start) {
          id = start.reply;
          started = true;
          await this.api.call('/jobs/' + id + '/reply', {
            body: { questionId: start.questionId, answer: start.answer },
            signal,
          });
        } else if ('parent' in start) {
          this.status = { stage: 'running' };
          const reply = state.parse(
            await this.api.call('/jobs/' + start.parent + '/continue', {
              body: {
                requestKey,
                parentResultHash: start.parentResultHash,
                ...(start.originalInputs ? { originalInputs: true } : {}),
                message: start.message,
              },
              signal,
            }),
          );
          id = reply.id;
          started = true;
        } else {
          const job =
            'repair' in start
              ? identity.parse(
                  await this.api.call('/jobs/' + start.repair + '/repair-workflow', {
                    body: { requestKey, message: start.message },
                    signal,
                  }),
                )
              : 'prepare' in start
                ? identity.parse(
                    await this.api.call('/jobs/' + start.prepare + '/prepare-workflow', {
                      body: {
                        requestKey,
                        name: 'New workflow',
                        kind: 'deterministic',
                        inputIndexes: start.inputIndexes,
                      },
                      signal,
                    }),
                  )
                : await this.reserve(start, requestKey, signal);
          id = job.id;
          signal.throwIfAborted();
          started = true;
          runStartedAt = Date.now();
          await this.api
            .call('/jobs/' + id + '/start', { body: { scriptHash: job.scriptHash }, signal })
            .catch(() => signal.throwIfAborted());
        }
        signal.throwIfAborted();
        this.status = { stage: 'running', runStartedAt };
        for (let attempt = 0; attempt < 3600; attempt++) {
          const data = await this.poll(id, signal);
          signal.throwIfAborted();
          const current = state.parse(data);
          if (current.id !== id) throw new Problem(unknownStatus);
          this.status = updateProgress(this.status, current.progress);
          if (['ready', 'approved'].includes(current.state))
            return { ...verifyResult(data), status: this.status };
          if (current.state === 'awaiting_input') {
            const turn = awaitingInput.parse(data).conversation.at(-1)!;
            const parsed = visualQuestions.safeParse(turn.questions);
            const question = {
              id: turn.id,
              question: turn.question,
              ...(parsed.success ? { questions: parsed.data } : {}),
            };
            return { id, question, status: this.status };
          }
          if (current.state === 'uploaded') {
            started = false;
            throw new Problem('The job did not start. Refresh workflows.');
          }
          if (current.state === 'failed' && current.failure === 'LoginRequired')
            throw new LoginRequired();
          if (current.state === 'failed' && current.failure === 'SavedWorkflowFailed')
            throw new FailedRun(id);
          if (current.state !== 'running')
            throw new Problem(
              current.state === 'cancelled'
                ? 'Run cancelled.'
                : (failures.get(current.failure ?? '') ??
                    ('project' in start
                      ? 'Report failed. Check the workbook, template and project.'
                      : 'The server could not complete this task. Check the inputs and server account.')),
            );
          await delay(attempt < 10 ? 500 : 1500, undefined, { signal });
        }
        throw new Problem(unknownStatus);
      } catch (error) {
        if (!started && ('prepare' in start || ('inputs' in start && start.inputs.length)))
          await this.api
            .call('/v2/uploads/cancel', { body: { requestKey } })
            .catch(() => undefined);
        if (signal.aborted) {
          if (started && id) await this.cancel(id);
          if ('parent' in start) throw new Problem(unknownStatus);
          throw new Problem('Upload stopped.');
        }
        throw error;
      }
    });
  }
}
