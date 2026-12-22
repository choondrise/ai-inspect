import type { BrowserWindow } from 'electron';
import { runCases, type Approval } from './trialCases';
import { z } from 'zod';
import {
  definition,
  type Execution,
  type Operation,
  type SavedCard,
} from '../src/desktop/workflow';
import type { Reply } from '../src/desktop/contract';
import { digest, Problem } from './network';
import type { Reports } from './report';
import { accountState } from '../src/desktop/contract';
import { FailedRun, type Result } from './jobs';
import { Documents } from './documents';
import { VisualSession } from './visualSession';
import { app, dialog } from 'electron';
import { VisualCache } from './visualCache';
import { dialogText } from './dialogLanguage';

const candidate = z.object({
  comparison: definition.shape.comparison,
  inputs: definition.shape.inputs,
  ruleSummary: definition.shape.ruleSummary,
  conditions: definition.shape.conditions,
  plan: z.object({ outputs: definition.shape.outputs }),
});
type Turn = {
  files: string[];
  context: string;
  question?: string;
  preparing?: string;
  prepared?: boolean;
  repair?: boolean;
};
export class Workflows {
  private docs: Documents;
  private visual: VisualSession;
  clearVisual() {
    this.visual.clear();
  }
  discardVisual(files: string[]) {
    this.visual.discard(files);
  }
  private failures = new Map<string, string[]>();
  private results = new Map<string, Result>();
  private turns = new Map<string, Turn>();
  private candidates = new Map<string, { card: SavedCard; source: string }>();
  private reviews = new Map<string, Approval>();
  constructor(
    win: BrowserWindow,
    private jobs: Reports,
  ) {
    this.docs = new Documents(win, jobs);
    this.visual = new VisualSession(
      jobs,
      async () =>
        (
          await dialog.showOpenDialog(win, {
            title: dialogText(win, 'Choose documents'),
            properties: ['openFile', 'multiSelections'],
            filters: [
              { name: dialogText(win, 'Documents'), extensions: ['docx', 'xls', 'xlsm', 'xlsx'] },
            ],
          })
        ).filePaths,
      new VisualCache(app.getPath('userData')),
    );
  }
  private result(id: string) {
    const result = this.results.get(id);
    if (!result) throw new Problem('This result is no longer available.');
    return result;
  }
  private finish(job: Result): Execution {
    this.results.set(job.id, job);
    return {
      id: job.id,
      outputs: job.outputs.map((item) => item.name),
      summary: job.validation?.summary ?? 'Files ready',
    };
  }
  private prepared(job: Result, source: string): Execution {
    const parsed = candidate.parse(job.workflowCandidate);
    const card = {
      id: job.id,
      version: 1,
      name: 'Trial setup',
      definitionHash: digest(JSON.stringify(job.workflowCandidate)),
      comparison: parsed.comparison,
      inputs: parsed.inputs,
      ruleSummary: parsed.ruleSummary,
      conditions: parsed.conditions,
      outputs: parsed.plan.outputs,
    };
    this.candidates.set(job.id, { card, source });
    return { ...this.finish(job), candidate: card };
  }
  private async chat(op: Extract<Operation, { kind: 'chat' }>) {
    const prior = op.parent ? this.turns.get(op.parent) : undefined;
    if (op.parent && !prior) throw new Problem('Start a new chat.');
    const context = [prior?.context, 'User: ' + op.text].filter(Boolean).join('\n');
    const failed = op.repair ? this.failures.get(op.repair) : undefined;
    if ((op.repair && (!failed || prior)) || ((failed || prior?.repair) && op.files.length))
      throw new Problem('Invalid repair request.');
    const repair = !!failed || !!prior?.repair;
    const files = failed ?? [...(prior?.files ?? []), ...op.files];
    if (op.originalInputs && (!prior || op.files.length || op.repair || prior.question))
      throw new Problem('Invalid repair request.');
    const continuation =
      prior?.files.length && (!prior.prepared || repair) && !prior.question && !op.files.length;
    if (files.length > 128 || (!continuation && context.length > 16000))
      throw new Problem('This conversation has reached the server limit. Start a new chat.');
    const parent = op.parent;
    const job = await this.jobs.submit(
      op.repair
        ? { repair: op.repair, message: op.text }
        : parent && prior?.question && !op.files.length
          ? { reply: parent, questionId: prior.question, answer: op.text }
          : parent && continuation
            ? {
                parent,
                parentResultHash: this.result(parent).resultHash,
                message: op.text,
                ...(op.originalInputs ? { originalInputs: true as const } : {}),
              }
            : {
                inputs: this.docs.inputs(files),
                script: JSON.stringify({
                  kind: files.length ? 'document-prompt-v1' : 'author-chat-v1',
                  prompt: context,
                }),
              },
    );
    const source = op.files.length ? undefined : prior?.preparing;
    if ('question' in job) {
      this.turns.set(job.id, {
        files,
        repair,
        context: context + '\nAssistant: ' + job.question.question,
        question: job.question.id,
        ...(source ? { preparing: source } : {}),
      });
      return {
        execution: {
          id: job.id,
          outputs: [],
          summary: job.question.question,
          question: job.question.id,
        },
        status: job.status,
      };
    }
    const execution = source ? this.prepared(job, source) : this.finish(job);
    this.turns.set(job.id, {
      files,
      repair,
      prepared: !!source,
      context: context + '\nAssistant: ' + execution.summary,
    });
    return { execution, status: job.status };
  }
  async suggest(id: string, hash: string, path: string) {
    const card = (await this.jobs.api.catalog()).custom.find(
      (c) => c.id === id && c.definitionHash === hash,
    );
    if (!card) throw new Problem('Workflow changed. Refresh workflows.');
    return this.docs.suggest(path, card.inputs);
  }
  async handle(op: Exclude<Operation, { kind: 'suggest' }>): Promise<Reply> {
    const api = this.jobs.api;
    switch (op.kind) {
      case 'account': {
        const { action, session } = op;
        return {
          account: accountState.parse(await api.call('/v1/account', { body: { action, session } })),
        };
      }
      case 'delete': {
        const { target } = op;
        const path =
          'project' in target
            ? '/v1/inspections/' + target.project
            : '/v1/workflows/' + target.id + '?version=' + target.version;
        z.strictObject({ deleted: z.literal(true) }).parse(
          await api.call(path, { method: 'DELETE' }),
        );
        return { notice: 'Workflow deleted.' };
      }
      case 'rollback': {
        z.object({ id: z.literal(op.id), version: z.literal(op.version + 1) }).parse(
          await api.call('/v1/workflows/' + op.id + '/rollback', { body: { version: op.version } }),
        );
        return { notice: 'Previous version restored.' };
      }
      case 'pick':
        return this.docs.pick(op.multiple);
      case 'visualPreview':
        return this.visual.preview(op.id);
      case 'visualPick':
        return this.visual.pick();
      case 'visualRun':
        return this.visual.run(op);
      case 'visualApprove':
        this.visual.approve(op.id);
        return {};
      case 'visualDiscard':
        this.discardVisual(op.files);
        return {};
      case 'download': {
        if (op.names || op.from !== undefined) {
          const result = this.visual.approvedResult(op.id);
          if (!result || !op.names || op.archive) throw new Problem('Invalid visual result.');
          return this.docs.visualDownload(result, op.names, op.index, op.from);
        }
        return this.docs.download(
          this.visual.approvedResult(op.id) ?? this.result(op.id),
          op.index,
          op.archive,
        );
      }
      case 'edit':
        await api.call('/v1/workflows/' + op.id + '/metadata', { body: op.details, method: 'PUT' });
        return { notice: 'Changes saved.' };
      case 'chat':
        return this.chat(op);
      case 'execute': {
        const card = (await api.catalog()).custom.find(
          (c) => c.id === op.id && c.definitionHash === op.definitionHash,
        );
        if (!card) throw new Problem('Workflow changed. Refresh workflows.');
        const script = JSON.stringify({
          kind: 'saved-workflow-run-v1',
          workflowId: card.id,
          definitionHash: card.definitionHash,
        });
        try {
          const job = await this.jobs.submit({
            script,
            inputs: this.docs.inputs(op.files, card.inputs),
          });
          if ('question' in job) throw new Problem('Unexpected clarification.');
          return { execution: this.finish(job) };
        } catch (error) {
          if (!(error instanceof FailedRun)) throw error;
          this.failures.set(error.id, op.files);
          return { error: error.message, failedRun: error.id };
        }
      }
      case 'prepare': {
        if (!this.turns.has(op.id) || !this.result(op.id).outputs.length)
          throw new Problem('Generate examples first.');
        const job = await this.jobs.submit({ prepare: op.id, inputIndexes: op.inputIndexes });
        if ('question' in job) {
          const prior = this.turns.get(op.id)!;
          this.turns.set(job.id, {
            ...prior,
            preparing: op.id,
            question: job.question.id,
            context: prior.context + '\nAssistant: ' + job.question.question,
          });
          return {
            status: job.status,
            execution: {
              id: job.id,
              outputs: [],
              summary: job.question.question,
              question: job.question.id,
            },
          };
        }
        return { execution: this.prepared(job, op.id), status: job.status };
      }
      case 'trial': {
        const candidate = this.candidates.get(op.id);
        if (!candidate) throw new Problem('Set up trial first.');
        const { card, source } = candidate;
        const { completed, approval, status } = await runCases(
          op,
          card,
          this.result(source),
          !!this.turns.get(source)?.repair,
          this.docs,
          this.jobs,
        );
        const executions = completed.map(({ job, checked }) => ({
          ...this.finish(job),
          review: checked,
        }));
        const execution = executions[0]!;
        this.reviews.set(execution.id, approval);
        return { execution, additionalExecutions: executions.slice(1), status };
      }
      case 'publish': {
        const decision = this.reviews.get(op.id);
        if (!decision) throw new Problem('Review a completed trial first.');
        await api.call('/jobs/' + decision.candidate + '/activate-workflow', {
          body: {
            name: op.name,
            trialId: op.id,
            reviewHash: decision.reviewHash,
            ...(decision.additionalTrials.length && {
              additionalTrials: decision.additionalTrials,
            }),
            ...(op.override ? { override: op.override } : {}),
          },
        });
        return { notice: 'Workflow published.' };
      }
    }
  }
}
