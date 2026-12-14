import { Check, ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { useLanguage } from '../../shared/language';
import { Button } from '../../shared/ui';

export type RuleSummary = Record<'inputs' | 'business' | 'outputs', string[]>;
export function WorkflowRules({
  summary,
  conditions,
  refine,
}: {
  summary?: RuleSummary | undefined;
  conditions?: string | undefined;
  refine?: () => void;
}) {
  const { t, locale } = useLanguage();
  const [open, toggle] = useState(false);
  const id = useId();
  const groups = summary && [
    { title: t('Input requirements'), items: summary.inputs },
    { title: t('Business rules'), items: summary.business },
    { title: t('Output requirements'), items: summary.outputs },
  ];
  const full = conditions && (
    <ul className="rule-list">
      {Array.from(
        new Intl.Segmenter(locale, { granularity: 'sentence' }).segment(conditions),
        ({ segment, index }) => (
          <li key={index}>{segment}</li>
        ),
      )}
    </ul>
  );
  return (
    <div className="workflow-rules">
      <div className="rules-heading">
        <div>
          <strong>{t('Workflow rules')}</strong>
          <span className="rules-status">
            <Check size={16} aria-hidden="true" />
            {t('Automatically applied')}
          </span>
        </div>
        <Button tone="quiet" aria-expanded={open} aria-controls={id} onClick={() => toggle(!open)}>
          {open ? t('Hide details') : t('Show details')}
          <ChevronDown size={16} aria-hidden="true" />
        </Button>
      </div>
      {refine && (
        <p className="hint">
          {t('The workflow checks the input files and the generated results on every run.')}
        </p>
      )}
      <div id={id} hidden={!open}>
        {groups ? (
          <div className="rule-groups">
            {groups.map(({ title, items }) => (
              <div key={title}>
                <strong>{title}</strong>
                <ul className="rule-list">
                  {items.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          full
        )}
        {groups && full && (
          <details>
            <summary>{t('Full workflow conditions')}</summary>
            {full}
          </details>
        )}
        {refine && (
          <Button tone="quiet" onClick={refine}>
            {t('Refine rules in chat')}
          </Button>
        )}
      </div>
    </div>
  );
}
