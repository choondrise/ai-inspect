import { inputName, type Doc } from './visualPlan';
import { issuePick } from './issueLocation';
import type { Execution } from './workflow';
import type { Rule } from '../features/workflows/visual/selection';
import type { Question } from '../features/workflows/visual/questions';

// Resolve only against the ordered inputs submitted for this question. Display names
// can be duplicated or renamed and must never serve as the broker's identity.
export function liveQuestions(
  job: Execution | undefined,
  rules: Rule[],
  hr: boolean,
  inputs: Doc[] = [],
): Question[] {
  if (!job?.question) return [];
  if (!job.questions?.length)
    return [{ prompt: job.summary, detail: '', locations: [], options: [] }];
  const files = new Map(inputs.map((doc, i) => [inputName(doc, i), doc]));
  return job.questions.map((item) => {
    const rule = rules[item.instructionIndex];
    const issues: Question['locations'] = [];
    const seen = new Set<string>();
    for (const issue of item.issues ?? []) {
      if (!issue || seen.has(issue.file)) continue;
      const doc = files.get(issue.file);
      if (!doc) continue;
      const pick = issuePick(issue, doc);
      if (!pick) continue;
      seen.add(issue.file);
      issues.push({ name: (hr ? 'Problem ' : 'Issue ') + (issues.length + 1), pick });
    }
    return {
      prompt: item.prompt,
      detail: [
        item.detail,
        item.issues !== undefined && !issues.length
          ? hr
            ? 'Točno mjesto problema nije dostupno.'
            : 'No exact issue location is available.'
          : undefined,
      ]
        .filter(Boolean)
        .join(' '),
      locations:
        item.issues !== undefined
          ? issues
          : rule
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
