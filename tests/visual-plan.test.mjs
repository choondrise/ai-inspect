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
  data: { format: 'sfdt', data: '{}' },
};
const excel = { id: 'x', name: 'Source.xlsx', data: { format: 'spreadsheet', data: '{}' } };
function quote(name, block) {
  return {
    ...field(name, '17', block, 7),
    startOffset: '0;' + block + ';7',
    endOffset: '0;' + block + ';9',
  };
}
const rule = {
  target: quote(word.name, 1),
  sources: [range('Totals', 30, 1, 25, 0, excel.name)],
  text: 'Use the total.',
};
test('visual prompt binds repeated text and reverse wide ranges to the right file positions', () => {
  const plan = JSON.parse(visualMessage([excel, word], [rule]).split('\n').at(-1));
  assert.deepEqual(plan, [
    {
      target: {
        file: 'input_02.docx',
        startOffset: '0;1;7',
        endOffset: '0;1;9',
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
        [{ ...rule, sources: [range('Totals', 0, 0, 16384, 0, excel.name)] }],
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
    { target: quote(other.name, 0), sources: [rule.target], text: 'Use the same value.' },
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
