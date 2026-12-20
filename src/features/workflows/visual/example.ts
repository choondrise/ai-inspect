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
