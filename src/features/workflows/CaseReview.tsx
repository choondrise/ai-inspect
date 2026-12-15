import { useState, type ComponentProps } from 'react';
import { Trial } from './Authoring';
import { CaseSelector } from './CaseSelector';
import type { Check } from './model';
import { trialCases } from './trialCases';

type ReviewProps = Omit<ComponentProps<typeof Trial>, 'checks' | 'onDownload' | 'suiteMismatch'> & {
  results: Check[][];
  onDownload: (index: number) => void;
};

export function CaseReview({ results, configuration, onDownload, ...props }: ReviewProps) {
  const cases = trialCases(configuration);
  const states = results.map((checks) => checks.every((check) => !check.critical || check.passed));
  const [selected, select] = useState(() => Math.max(0, states.indexOf(false)));
  return (
    <>
      {cases.length > 1 && <CaseSelector current={selected} select={select} states={states} />}
      <Trial
        {...props}
        key={selected}
        checks={results[selected]!}
        configuration={cases[selected]!}
        suiteMismatch={states.includes(false)}
        onDownload={() => onDownload(selected)}
      />
    </>
  );
}
