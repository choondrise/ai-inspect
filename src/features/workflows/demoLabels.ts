import type { Locale } from '../../shared/localization';

// Only the synthetic review data is translated. Real workflow and file names are user content.
const samples = new Map<string, string>([
  ['Required columns', 'Obvezni stupci'],
  ['All expected fields are present.', 'Sva očekivana polja su prisutna.'],
  ['Source values', 'Izvorne vrijednosti'],
  [
    'All progress values match the reference.',
    'Svi podaci o napretku odgovaraju referentnoj datoteci.',
  ],
  [
    'One required progress value differs from the reference.',
    'Jedan podatak o napretku razlikuje se od referentne vrijednosti.',
  ],
  ['Record metadata', 'Podaci o zapisu'],
  [
    'Date and record number match the reference.',
    'Datum i broj zapisa odgovaraju referentnoj datoteci.',
  ],
  ['Table structure', 'Struktura tablice'],
  [
    'Table rows and headings match the reference.',
    'Retci i zaglavlja tablice odgovaraju referentnoj datoteci.',
  ],
  ['Weekly inspection report', 'Tjedni izvještaj o pregledu'],
  [
    'Update last week’s Word report with the current progress workbook.',
    'Ažurirajte prošlotjedni izvještaj u Wordu podacima iz nove radne knjige.',
  ],
  ['Site notes register', 'Evidencija bilješki s gradilišta'],
  [
    'Turn plain-text site notes into a consistent, dated register.',
    'Pretvorite tekstualne bilješke s gradilišta u jedinstvenu evidenciju s datumima.',
  ],
  ['Site notes review pack', 'Paket bilješki za pregled'],
  [
    'Create a register and a follow-up summary from a single notes file.',
    'Iz jedne datoteke s bilješkama izradite evidenciju i sažetak sljedećih koraka.',
  ],
  ['Inspection review pack', 'Dokumenti za pregled'],
  [
    'Create a Word report and a separate follow-up summary.',
    'Izradite izvještaj u Wordu i zaseban sažetak sljedećih koraka.',
  ],
  ['Site documentation batch', 'Skupna obrada dokumentacije gradilišta'],
  [
    'Review a large batch with seven source files and 48 individual extracts.',
    'Pregledajte sedam izvornih datoteka i 48 pojedinačnih izvadaka.',
  ],
  ['Daily handover note', 'Dnevna primopredaja'],
  [
    'Prepare a short handover note from the latest site notes.',
    'Sastavite kratku primopredajnu bilješku iz najnovijih bilješki s gradilišta.',
  ],
  ['Text', 'Tekst'],
  ['7 files', '7 datoteka'],
  ['Weekly progress.xlsx', 'Tjedni napredak.xlsx'],
  ['Previous progress.xlsx', 'Prethodni napredak.xlsx'],
  ['Inspection template.docx', 'Predložak izvještaja.docx'],
  ['Earlier inspection.docx', 'Prethodni izvještaj.docx'],
  ['Site notes', 'Bilješke s gradilišta'],
  ['Site notes.txt', 'Bilješke s gradilišta.txt'],
  ['Site notes register.txt', 'Evidencija bilješki s gradilišta.txt'],
  ['Daily handover note.txt', 'Dnevna primopredaja.txt'],
  ['Week 2 progress.xlsx', 'Napredak u drugom tjednu.xlsx'],
  ['Week 1 report.docx', 'Izvještaj za prvi tjedan.docx'],
  ['Approved report.docx', 'Odobreni izvještaj.docx'],
]);

export function demoName(name: string, locale: Locale) {
  if (locale === 'en') return name;
  return (
    samples.get(name) ??
    name
      .replace(/^Inspection report - /, 'Izvještaj o pregledu - ')
      .replace(/^Follow-up summary - /, 'Sažetak sljedećih koraka - ')
      .replace(/^Inspection extract /, 'Izvadak pregleda ')
      .replace(/^Area ([A-D]) notes/, 'Bilješke za područje $1')
      .replace(/^Assistant files - /, 'Datoteke asistenta - ')
  );
}
