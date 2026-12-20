import test from 'node:test';
import assert from 'node:assert/strict';
import { originalFor, visualMessage } from '../src/desktop/visualPlan.ts';
import {
  columnLabel,
  range,
  field,
  uniqueNames,
} from '../src/features/workflows/visual/selection.ts';
const word = {
  id: 'w',
  name: 'Source.docx',
  data: {
    kind: 'word',
    blocks: [
      { location: 'Body paragraph 1', text: 'Value: 17' },
      { location: 'Body paragraph 2', text: 'Value: 17' },
    ],
  },
};
const excel = {
  id: 'x',
  name: 'Source.xlsx',
  data: {
    kind: 'excel',
    sheets: [{ name: 'Totals', rows: [Array(31).fill(''), Array(31).fill('')] }],
  },
};
const rule = {
  target: field(word.name, '17', 1, 7),
  sources: [range('Totals', 30, 1, 25, 0, excel.name)],
  text: 'Use the total.',
};
test('visual prompt binds repeated text and reverse wide ranges to the right file positions', () => {
  const plan = JSON.parse(visualMessage([excel, word], [rule]).split('\n').at(-1));
  assert.deepEqual(plan, [
    {
      target: {
        file: 'input_02.docx',
        location: 'Body paragraph 2',
        start: 7,
        end: 9,
        quote: '17',
      },
      sources: [{ file: 'input_01.xlsx', sheet: 'Totals', range: 'Z1:AE2' }],
      instruction: rule.text,
    },
  ]);
  assert.equal(columnLabel(255), 'IV');
  assert.throws(() => visualMessage([word], [rule]), /Missing document/);
  assert.throws(
    () => visualMessage([word, excel], [{ ...rule, target: field(word.name, 'changed', 1) }]),
    /Invalid text/,
  );
  assert.throws(
    () =>
      visualMessage(
        [word, excel],
        [{ ...rule, sources: [range('Other', 0, 0, 0, 0, excel.name)] }],
      ),
    /Invalid spreadsheet/,
  );
});
test('bind Word data to Excel or another Word target without relying on filename matching', () => {
  const other = { ...word, name: 'Other.docx', id: 'w2' };
  const rules = [
    {
      target: range('Totals', 1, 1, 1, 1, excel.name),
      sources: [rule.target],
      text: 'Copy the value.',
    },
    { target: field(other.name, '17', 0, 7), sources: [rule.target], text: 'Use the same value.' },
  ];
  const inputs = [word, excel, other];
  const plan = JSON.parse(visualMessage(inputs, rules).split('\n').at(-1));
  assert.equal(plan[0].target.range, 'B2');
  assert.equal(plan[1].target.file, 'input_03.docx');
  assert.equal(plan[1].sources[0].file, 'input_01.docx');
  assert.equal(originalFor({ ...other, name: 'updated.docx' }, inputs, rules), other);
  assert.equal(
    originalFor({ ...other, name: 'updated.docx' }, inputs, [rule, ...rules]),
    undefined,
  );
  assert.equal(originalFor({ ...other, name: 'result_03.docx' }, inputs, [rule, ...rules]), other);
  assert.deepEqual(uniqueNames(['File.xlsx'], ['file.xlsx', 'file.xlsx']), [
    'file (2).xlsx',
    'file (3).xlsx',
  ]);
});
