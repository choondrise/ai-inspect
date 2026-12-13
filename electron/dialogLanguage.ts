import type { BrowserWindow } from 'electron';
import type { Locale } from '../src/shared/localization';

const languages = new WeakMap<BrowserWindow, Locale>();
const titles = {
  'Choose trusted installation settings': 'Odaberite pouzdane postavke instalacije',
  'AI Inspect connection': 'Veza za AI Inspect',
  'Choose folder': 'Odaberite mapu',
  'Excel workbook': 'Radna knjiga programa Excel',
  'Word template': 'Predložak programa Word',
  'Save report as a new document': 'Spremite izvještaj kao novi dokument',
  'Word document': 'Dokument programa Word',
  'Choose documents': 'Odaberite dokumente',
  Documents: 'Dokumenti',
  Result: 'Rezultat',
  'Save as': 'Spremi kao',
  'An operation is in progress.': 'Obrada je u tijeku.',
  'Closing will request cancellation. Processing may continue on the server.':
    'Zatvaranjem se šalje zahtjev za prekid. Obrada se može nastaviti na poslužitelju.',
  Stay: 'Ostani',
  'Stop and close': 'Zaustavi i zatvori',
};
export function setDialogLanguage(window: BrowserWindow, locale: Locale) {
  languages.set(window, locale);
}
export function dialogText(window: BrowserWindow, label: keyof typeof titles) {
  return languages.get(window) === 'hr' ? titles[label] : label;
}
