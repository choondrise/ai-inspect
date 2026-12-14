import type { BrowserWindow } from 'electron';
import { confirmsRules, sameRules, selectedRules } from '../src/features/workflows/comparison';
import { z } from 'zod';
import {
  definition,
  review,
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
  private failures = new Map<string, string[]>();
  private results = new Map<string, Result>();
  private turns = new Map<string, Turn>();
  private candidates = new Map<string, { card: SavedCard; source: string }>();
  private reviews = new Map<string, { candidate: string; reviewHash: string }>();
  constructor(
    win: BrowserWindow,
    private jobs: Reports,
  ) {
    this.docs = new Documents(win, jobs);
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
    if (files.length > 128 || context.length > 16000)
      throw new Problem('This conversation has reached the server limit. Start a new chat.');
    const parent = op.parent;
    const job = await this.jobs.submit(
      op.repair
        ? { repair: op.repair, message: op.text }
        : parent && prior?.question && !op.files.length
          ? { reply: parent, questionId: prior.question, answer: op.text }
          : parent &&
              prior?.files.length &&
              (!prior.prepared || repair) &&
              !prior.question &&
              !op.files.length
            ? { parent, parentResultHash: this.result(parent).resultHash, message: op.text }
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
      case 'download':
        return this.docs.download(this.result(op.id), op.index, op.archive);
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
        const rules = selectedRules(card.outputs, op.comparison);
        if (
          !sameRules(rules, op.comparison ?? []) ||
          (rules.length && this.turns.get(source)?.repair)
        )
          throw new Problem('Comparison unavailable. Refresh workflows.');
        const inputs = this.docs.inputs(op.files, card.inputs);
        const references = await this.docs.references(
          op.references,
          card.outputs,
          this.result(source),
        );
        const script = JSON.stringify({
          kind: 'saved-workflow-trial-v1',
          candidate: card.id,
          ...(rules.length ? { comparison: rules } : {}),
          definitionHash: card.definitionHash,
          references: references.map((r) => r.name),
        });
        const job = await this.jobs.submit({
          script,
          inputs: [...inputs, ...references],
          requiresComparison: !!rules.length,
        });
        if ('question' in job) throw new Problem('Unexpected clarification.');
        const checked = await this.jobs.operation(job.status, async (signal) => {
          try {
            const data = await api.call('/jobs/' + job.id + '/review-workflow', { signal });
            signal.throwIfAborted();
            return review.parse(data);
          } catch (error) {
            if (signal.aborted) throw new Problem('The job finished before it could be stopped.');
            throw error;
          }
        });
        if (
          checked.pairs.length !== card.outputs.length ||
          job.outputs.length !== card.outputs.length ||
          checked.pairs.some(
            (pair, i) =>
              !confirmsRules(pair, rules) ||
              pair.output !== card.outputs[i] ||
              pair.reference !== references[i]?.name ||
              !job.outputs.some((output) => output.name === pair.output),
          )
        )
          throw new Problem('Trial files changed. Run a new trial.');
        this.reviews.set(job.id, { candidate: card.id, reviewHash: checked.reviewHash });
        return { execution: { ...this.finish(job), review: checked }, status: job.status };
      }
      case 'publish': {
        const decision = this.reviews.get(op.id);
        if (!decision) throw new Problem('Review a completed trial first.');
        await api.call('/jobs/' + decision.candidate + '/activate-workflow', {
          body: {
            name: op.name,
            trialId: op.id,
            reviewHash: decision.reviewHash,
            ...(op.override ? { override: op.override } : {}),
          },
        });
        return { notice: 'Workflow published.' };
      }
    }
  }
}
