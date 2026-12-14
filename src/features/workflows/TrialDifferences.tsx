import { useState } from 'react';
import { useLanguage } from '../../shared/language';
import { Button } from '../../shared/ui';
import type { Evidence } from './comparison';
import { location } from './comparisonText';
import { changedSpan } from './differences';
import './differences.css';

function Value({ value, other }: { value: string | null; other: string | null }) {
  const { t } = useLanguage();
  if (!value) return <em>{t(value === null ? 'Missing value' : 'Empty text')}</em>;
  const [before, changed, after] = changedSpan(value, other);
  return (
    <bdi>
      {before}
      {changed && <mark>{changed}</mark>}
      {after}
    </bdi>
  );
}

export function Differences({ pair }: { pair: Evidence }) {
  const lang = useLanguage();
  const { t, locale } = lang;
  const [all, expand] = useState(false);
  if (pair.match || !pair.differences?.length) return null;
  const hr = locale === 'hr';
  const locations = pair.differences;
  return (
    <div className="difference-list">
      {locations.slice(0, all ? locations.length : 1).map((key, i) => {
        const item = pair.details?.find((detail) => detail.location === key);
        const label = location(key, lang)
          .replace(
            /\bT(\d+) R(\d+) C(\d+)\b/g,
            hr ? 'Tablica $1 · Redak $2 · Stupac $3' : 'Table $1 · Row $2 · Column $3',
          )
          .replace(/(?<=\/ )P(\d+)\b/g, hr ? 'Odlomak $1' : 'Paragraph $1');
        return (
          <div key={i}>
            <strong>{label}</strong>
            {item && (
              <dl className="difference-values">
                <div>
                  <dt>{t('Expected')}</dt>
                  <dd>
                    <Value value={item.expected} other={item.generated} />
                  </dd>
                </div>
                <div>
                  <dt>{t('Generated')}</dt>
                  <dd>
                    <Value value={item.generated} other={item.expected} />
                  </dd>
                </div>
              </dl>
            )}
          </div>
        );
      })}
      {locations.length > 1 && (
        <Button tone="quiet" aria-expanded={all} onClick={() => expand(!all)}>
          {all ? t('Hide details') : t('Show details') + ' (+' + (locations.length - 1) + ')'}
        </Button>
      )}
      {locations.length === 10 && <small>{t('Showing up to 10 differences per file.')}</small>}
    </div>
  );
}
