import { range, field, type Rule } from './selection';
export * from './selection';
export const files = [
  'Progress.xlsx',
  'Report.docx',
  'Notes.docx',
  'Archive.xls',
  'Register.xlsm',
] as const;
export const sheets = {
  Progress: [
    ['Item', 'Inspection area', 'Planned', 'Checked', 'Progress'],
    ['01', 'Foundations', '24', '24', '100%'],
    ['02', 'Steel frame', '32', '28', '88%'],
    ['03', 'Roof panels', '20', '15', '75%'],
    ['04', 'Windows', '40', '24', '60%'],
    ['05', 'Electrical', '16', '8', '50%'],
    ['06', 'Drainage', '12', '9', '75%'],
    ['07', 'Fire doors', '10', '4', '40%'],
    ['08', 'Lifts', '6', '0', '0%'],
    ['Total', 'All areas', '160', '112', 'N/A'],
  ],
  Details: [
    ['Project', 'Site', 'Date', 'Inspector', 'Week'],
    ['North Quay', 'Hall B', '27 Nov', 'I. Marin', '48'],
  ],
};
export const examples: Rule[] = [
  {
    target: range('Progress', 4, 9, 4, 9, files[0]),
    sources: [range('Progress', 2, 9, 3, 9, files[0])],
    text: 'Calculate overall progress from checked and planned totals.',
  },
  {
    target: field(files[1], '55%', 3),
    sources: [range('Progress', 4, 9, 4, 9, files[0])],
    text: 'Use the overall progress from the workbook.',
  },
];

// Offline review fixture. The sidebar only consumes the question and its locations.
export function progressQuestion(instruction: Rule, hr: boolean) {
  const progress = range('Progress', 4, 9, 4, 9, files[0]);
  const totals = range('Progress', 2, 9, 3, 9, files[0]);
  return {
    instruction,
    prompt: hr ? 'Kako izračunati napredak za izvještaj?' : 'Which figure should go in the report?',
    detail: hr
      ? 'U izvještaju je 55 %. U ćeliji E10 trenutačno piše N/A. Prva uputa izračunat će tu vrijednost.'
      : 'The report shows 55%. E10 says N/A until the first instruction calculates progress.',
    locations: [
      { name: hr ? 'Napredak u izvještaju' : 'Report percentage', pick: instruction.target },
      { name: hr ? 'Ukupni napredak' : 'Overall progress', pick: progress },
      { name: hr ? '160 planirano, 112 provjereno' : '160 planned, 112 checked', pick: totals },
    ],
    options: [
      {
        label: hr ? 'Preuzmi novi rezultat iz E10' : 'Use E10 after calculation',
        text: hr
          ? 'Preuzmi novi postotak iz ćelije E10 nakon izračuna.'
          : 'Copy the updated percentage from E10 after calculation.',
        sources: [progress],
      },
      {
        label: hr ? 'Izračunaj iz ukupnih vrijednosti' : 'Calculate from the totals',
        text: hr
          ? 'Podijeli broj provjerenih stavki s planiranim brojem i prikaži postotak.'
          : 'Divide checked by planned and show the result as a percentage.',
        sources: [totals],
      },
    ],
  };
}

export function precisionQuestion(instruction: Rule, hr: boolean) {
  const totals = range('Progress', 2, 9, 3, 9, files[0]);
  return {
    instruction,
    prompt: hr ? 'Kako prikazati postotak u tablici?' : 'How should the percentage look in Excel?',
    detail: hr
      ? 'Ukupno je provjereno 112 od 160 stavki. Odaberite koliko decimala prikazati u ćeliji E10.'
      : '112 of 160 checks are complete. Choose how many decimal places to show in E10.',
    locations: [
      { name: hr ? 'Rezultat izračuna' : 'Calculated result', pick: instruction.target },
      { name: hr ? 'Planirano i provjereno' : 'Planned and checked', pick: totals },
    ],
    options: [
      {
        label: hr ? 'Bez decimala · 70 %' : 'Whole percent · 70%',
        text: hr
          ? 'Podijeli provjereno s planiranim i prikaži postotak bez decimala.'
          : 'Divide checked by planned and display a whole percentage.',
        sources: [totals],
      },
      {
        label: hr ? 'Jedna decimala · 70,0 %' : 'One decimal place · 70.0%',
        text: hr
          ? 'Podijeli provjereno s planiranim i prikaži postotak s jednom decimalom.'
          : 'Divide checked by planned and display the percentage with one decimal place.',
        sources: [totals],
      },
    ],
  };
}
