import { LABELS } from './labels';
import { croatianMessage } from './messages';

export type Locale = 'en' | 'hr';
type Label = keyof typeof LABELS;
const croatianCounts = {
  workflow: { one: 'postupak', few: 'postupka', other: 'postupaka' },
  input: { one: 'ulaz', few: 'ulaza', other: 'ulaza' },
  output: { one: 'izlaz', few: 'izlaza', other: 'izlaza' },
  file: { one: 'datoteka', few: 'datoteke', other: 'datoteka' },
};
const plural = new Intl.PluralRules('hr');
export function preferredLocale(tag: string): Locale {
  return tag.toLowerCase().split('-')[0] === 'hr' ? 'hr' : 'en';
}

export function calendarDate(iso: string, locale: Locale) {
  const date = new Date(iso + 'T00:00:00Z');
  return Number.isNaN(date.valueOf())
    ? ''
    : date.toLocaleDateString(locale, {
        timeZone: 'UTC',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
}

export function language(locale: Locale) {
  return {
    locale,
    t: (key: Label): string => (locale === 'hr' ? LABELS[key] : key),
    message: (value: string | undefined) =>
      locale === 'hr' && value ? croatianMessage(value) : value,
    countLabel: (count: number, noun: keyof typeof croatianCounts) => {
      if (locale === 'en') return count + ' ' + noun + (count === 1 ? '' : 's');
      const forms = croatianCounts[noun];
      const category = plural.select(count);
      return (
        count +
        ' ' +
        (category === 'one' ? forms.one : category === 'few' ? forms.few : forms.other)
      );
    },
  };
}
