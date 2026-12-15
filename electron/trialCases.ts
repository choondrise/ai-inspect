import { randomUUID } from 'node:crypto';
import { confirmsRules, sameRules, selectedRules } from '../src/features/workflows/comparison';
import { review, type Operation, type SavedCard } from '../src/desktop/workflow';
import type { Documents } from './documents';
import type { Result } from './jobs';
import type { Reports } from './report';
import { Problem } from './network';

type Trial = Extract<Operation, { kind: 'trial' }>;
export type Approval = {
  candidate: string;
  reviewHash: string;
  additionalTrials: { trialId: string; reviewHash: string }[];
};

export async function runCases(
  op: Trial,
  card: SavedCard,
  source: Result,
  repair: boolean,
  docs: Pick<Documents, 'inputs' | 'references'>,
  jobs: Reports,
) {
  const rules = selectedRules(card.outputs, op.comparison);
  if (!sameRules(rules, op.comparison ?? []) || (rules.length && repair))
    throw new Problem('Comparison unavailable. Refresh workflows.');
  if (repair && op.additionalCases)
    throw new Problem('Multiple test cases unavailable. Refresh workflows.');
  const cases = [op, ...(op.additionalCases ?? [])];
  const suite = cases.length > 1 ? { id: randomUUID(), count: cases.length } : undefined;
  const seen = new Set<string>();
  const completed: {
    job: Result & { status: import('../src/desktop/contract').Status };
    checked: ReturnType<typeof review.parse>;
  }[] = [];
  try {
    for (const [index, input] of cases.entries()) {
      if (suite) jobs.trialCase = { index, count: suite.count };
      const inputs = docs.inputs(input.files, card.inputs);
      const references = await docs.references(input.references, card.outputs, source);
      const script = JSON.stringify({
        kind: 'saved-workflow-trial-v1',
        candidate: card.id,
        ...(rules.length ? { comparison: rules } : {}),
        ...(suite && { suite: { ...suite, index } }),
        definitionHash: card.definitionHash,
        references: references.map((r) => r.name),
      });
      const job = await jobs.submit({
        script,
        inputs: [...inputs, ...references],
        requiresComparison: !!rules.length,
        ...(suite && { suite: { inputCount: inputs.length, seen } }),
      });
      if ('question' in job) throw new Problem('Unexpected clarification.');
      const checked = await jobs.operation(job.status, async (signal) => {
        try {
          const data = await jobs.api.call('/jobs/' + job.id + '/review-workflow', { signal });
          signal.throwIfAborted();
          return review.parse(data);
        } catch (error) {
          if (signal.aborted) throw new Problem('The job finished before it could be stopped.');
          throw error;
        }
      });
      if (
        completed.some((item) => item.job.id === job.id) ||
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
      completed.push({ job, checked });
    }
    const last = completed.at(-1)!;
    return {
      completed,
      status: jobs.trialCase ? { ...last.job.status, trialCase: jobs.trialCase } : last.job.status,
      approval: {
        candidate: card.id,
        reviewHash: completed[0]!.checked.reviewHash,
        additionalTrials: completed
          .slice(1)
          .map(({ job, checked }) => ({ trialId: job.id, reviewHash: checked.reviewHash })),
      } satisfies Approval,
    };
  } catch (error) {
    jobs.failedCase = jobs.trialCase?.index;
    throw error;
  } finally {
    jobs.trialCase = undefined;
  }
}
