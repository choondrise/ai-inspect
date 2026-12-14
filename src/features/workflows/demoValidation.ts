import type { RuleSummary } from './WorkflowRules';
import type { Rule } from './comparison';
import type { Check } from './model';

export function demoRules(hr: boolean, result?: Pick<Check, 'label' | 'detail'>): RuleSummary {
  const findings = result ? [`${result.label} · ${result.detail}`] : [];
  return hr
    ? {
        inputs: ['Priložite radnu knjigu i prethodni izvještaj u Wordu.', ...findings],
        business: [
          'Povežite retke prema broju stavke.',
          'Zaustavite obradu ako broj nedostaje ili se ponavlja.',
        ],
        outputs: ['Ažurirajte napredak i zadržite fotografije iz predloška.'],
      }
    : {
        inputs: ['Provide a workbook and the previous Word report.', ...findings],
        business: ['Match rows by item number.', 'Stop if a number is missing or duplicated.'],
        outputs: ['Update progress and keep the template photographs.'],
      };
}
export function demoProposal(tables: boolean): Rule[] {
  return tables ? ['word-body', 'word-tables', 'word-headers'] : ['word-body', 'word-headers'];
}
