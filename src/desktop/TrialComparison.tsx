import { useLanguage } from '../shared/language';
import { Button } from '../shared/ui';
import { sameRules, type Rule } from './comparison';
import { ruleName, ruleList } from './comparisonText';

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
  return (
    <fieldset className="form-section comparison">
      <legend>{t('Comparison')}</legend>
      <p className="hint">
        {t('Assistant proposal')} · {ruleList(proposal, lang)}
      </p>
      <div className="desktop-buttons">
        {available.map((id) => (
          <label key={id}>
            <input
              type="checkbox"
              checked={value.includes(id)}
              disabled={id === 'images' && !value.length}
              onChange={(event) =>
                change(event.target.checked ? [...value, id] : value.filter((item) => item !== id))
              }
            />
            {ruleName(id, lang)}
          </label>
        ))}
      </div>
      {available.includes('word-body') && (
        <p className="hint">
          {t(
            'Word body excludes tables. Enable the table check to compare each cell in its original position.',
          )}
        </p>
      )}
      {available.includes('excel-cells') && (
        <p className="hint">
          {t('Excel checks sheet order, cell addresses, values, formulas and merged cells.')}
        </p>
      )}
      <div className="desktop-buttons">
        <Button aria-pressed={value.length === 0} onClick={() => change([])}>
          {t('Exact file bytes')}
        </Button>
        <Button tone="quiet" disabled={sameRules(proposal, value)} onClick={() => change(proposal)}>
          {t('Reset to proposal')}
        </Button>
      </div>
      <p className="hint" role="status">
        {value.length
          ? t(
              'Content checks ignore formatting, timestamps, blank Word paragraphs and cached page numbers. Select images to compare embedded files.',
            )
          : t(
              'Comparison checks exact file bytes. Formatting and timestamps can cause differences.',
            )}
      </p>
      <p className="hint">
        {t('Files without a selected text or cell check require identical bytes.')}
      </p>
    </fieldset>
  );
}
