import { CircleHelp } from 'lucide-react';
import { useId, useState } from 'react';
import { useLanguage } from '../../shared/language';
import { Button } from '../../shared/ui';
import { sameRules, type Rule } from './comparison';
import { ruleName } from './comparisonText';

const hints = {
  'word-body': 'Compare paragraph text outside tables. Ignore blank paragraphs and formatting.',
  'word-tables': 'Compare rows, merged cells and values in their original positions.',
  'word-headers': 'Compare headers and footers. Ignore cached page numbers.',
  'excel-cells': 'Excel checks sheet order, cell addresses, values, formulas and merged cells.',
  images:
    'Compare embedded image files, regardless of placement. Select a text or cell check first.',
} as const;

export function TrialComparison({
  available,
  proposal,
  value,
  change,
}: {
  available: Rule[];
  proposal: Rule[];
  value: Rule[];
  change: (rules: Rule[]) => void;
}) {
  const lang = useLanguage();
  const { t } = lang;
  const id = useId();
  const [help, setHelp] = useState(false);
  return (
    <fieldset className="comparison">
      <legend>{t('Compare with expected output')}</legend>
      <div className="comparison-options">
        {available.map((rule) => (
          <label key={rule} title={t(hints[rule])}>
            <input
              type="checkbox"
              checked={value.includes(rule)}
              disabled={rule === 'images' && !value.length}
              aria-describedby={id + rule}
              onChange={(event) =>
                change(
                  event.target.checked ? [...value, rule] : value.filter((item) => item !== rule),
                )
              }
            />
            {ruleName(rule, lang)}
            <span id={id + rule} hidden>
              {t(hints[rule])}
            </span>
          </label>
        ))}
      </div>
      <div className="trial-actions">
        <Button
          aria-pressed={!value.length}
          title={t(
            'Comparison checks exact file bytes. Formatting and timestamps can cause differences.',
          )}
          onClick={() => change([])}
        >
          {t('Compare exact file bytes')}
        </Button>
        <Button tone="quiet" disabled={sameRules(proposal, value)} onClick={() => change(proposal)}>
          {t('Restore assistant suggestions')}
        </Button>
        <div
          className="comparison-help"
          onMouseEnter={() => setHelp(true)}
          onMouseLeave={() => setHelp(false)}
          onBlur={() => setHelp(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setHelp(false);
          }}
        >
          <Button
            tone="quiet"
            aria-label={t('About comparison')}
            aria-describedby={id}
            onFocus={() => setHelp(true)}
            onClick={() => setHelp(true)}
          >
            <CircleHelp size={17} aria-hidden="true" />
          </Button>
          <span role="tooltip" hidden={!help} id={id}>
            {t(
              'Content checks ignore formatting, timestamps, blank Word paragraphs and cached page numbers. Select images to compare embedded files.',
            )}{' '}
            {t('Files without a selected text or cell check require identical bytes.')}
          </span>
        </div>
      </div>
    </fieldset>
  );
}
