import type { Execution } from './workflow';
import type { Rule } from '../features/workflows/visual/selection';
import type { Question } from '../features/workflows/visual/questions';

// A server response may point only to an instruction already in this session.
export function liveQuestions(job: Execution | undefined, rules: Rule[], hr: boolean): Question[] {
  if (!job?.question) return [];
  if (!job.questions?.length)
    return [{ prompt: job.summary, detail: '', locations: [], options: [] }];
  return job.questions.map((item) => {
    const rule = rules[item.instructionIndex];
    return {
      prompt: item.prompt,
      detail: item.detail ?? '',
      locations: rule
        ? [
            { name: hr ? 'Mjesto promjene' : 'Change here', pick: rule.target },
            ...rule.sources.map((pick, i) => ({
              name: (hr ? 'Izvor ' : 'Source ') + (i + 1),
              pick,
            })),
          ]
        : [],
      options: item.options.map((label) => ({ label, text: label, sources: [] })),
    };
  });
}
