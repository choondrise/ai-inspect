import type { language } from '../../shared/localization';
import type { Rule, Evidence } from './comparison';

const labels = {
  'word-body': 'Word body',
  'word-tables': 'Word tables and cells',
  'word-headers': 'Word headers and footers',
  'excel-cells': 'Excel sheets and cells',
  images: 'Embedded images',
} as const;
type Language = ReturnType<typeof language>;
export const ruleName = (id: Rule, { t }: Language) => t(labels[id]);
export const ruleList = (rules: Rule[], lang: Language) =>
  rules.length ? rules.map((id) => ruleName(id, lang)).join(' · ') : lang.t('Exact file bytes');

export function location(value: string, lang: Language) {
  if (lang.locale === 'en') return value;
  return value
    .replace('Workbook date system', 'Datumski sustav radne knjige')
    .replace('Workbook defined names', 'Definirani nazivi radne knjige')
    .replace('Workbook sheet count', 'Broj listova radne knjige')
    .replace(' rows ', ' broj redaka ')
    .replace(' vs ', ' prema ')
    .replace(' layout', ' raspored')
    .replace(' position', ' položaj')
    .replace('Embedded images', 'Ugrađene slike')
    .replace('Unsupported document', 'Nepodržani dokument')
    .replace('Body', 'Tekst')
    .replace('Header', 'Zaglavlje')
    .replace('Footer', 'Podnožje')
    .replace('Sheet', 'List')
    .replace('identity', 'naziv ili redoslijed')
    .replace('merges', 'spojene ćelije');
}
export function comparisonDetail(
  pair: Evidence | undefined,
  lang: Language,
  includeLocations = true,
) {
  const { t } = lang;
  if (!pair?.comparison?.length)
    return pair?.match
      ? t('Exact match')
      : t('Different file bytes. Review the output against its reference.');
  const detail = [
    pair.match ? t('Selected checks passed') : t('Selected checks failed'),
    ruleList(pair.comparison, lang),
    pair.exact ? t('Exact match') : t('Different bytes'),
  ];
  if (includeLocations && pair.differences?.length)
    detail.push(
      t('Differences') + ' · ' + pair.differences.map((value) => location(value, lang)).join(', '),
    );
  return detail.join('. ');
}
