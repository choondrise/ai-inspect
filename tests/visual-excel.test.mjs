import assert from 'node:assert/strict';
import test from 'node:test';
import { utils, write } from '@e965/xlsx';
import { DOMParser } from '@xmldom/xmldom';
import { parsePreview } from '../src/desktop/visualPreview.ts';
import { visualMessage, originalFor } from '../src/desktop/visualPlan.ts';
import { uniqueNames, range, workbook } from '../src/features/workflows/visual/selection.ts';
function sample(bookType) {
  const book = utils.book_new();
  utils.book_append_sheet(book, utils.aoa_to_sheet([['Čakovec', 42], [], [true, 'value']]), 'Data');
  utils.book_append_sheet(book, utils.aoa_to_sheet([[null, null, 'Other']]), 'More');
  return new Uint8Array(write(book, { type: 'array', bookType }));
}
for (const type of ['xls', 'xlsm', 'xlsx'])
  test('visual ' + type + ' preview, labels and prompt retain original format', (t) => {
    const before = globalThis.DOMParser;
    globalThis.DOMParser = DOMParser;
    t.after(() => {
      if (before) globalThis.DOMParser = before;
      else delete globalThis.DOMParser;
    });
    const name = 'Report.' + type.toUpperCase();
    const bytes = sample(type);
    const original = bytes.slice();
    const data = parsePreview(name, bytes);
    assert.deepEqual(bytes, original);
    assert.equal(data.sheets[0].rows[0][0], 'Čakovec');
    assert.equal(data.sheets[0].rows[0][1], '42');
    assert.equal(data.sheets[0].rows[2][1], 'value');
    assert.equal(data.sheets[1].rows[0][2], 'Other');
    assert.deepEqual(uniqueNames([name], [name]), ['Report (2).' + type.toUpperCase()]);
    assert.ok(workbook(name));
    const docs = [{ id: 'one', name, data }];
    const rules = [
      { target: range('Data', 1, 0, 1, 0, name), sources: [], text: 'Update this cell.' },
    ];
    const prompt = visualMessage(docs, rules);
    assert.equal(JSON.parse(prompt.split('\n').at(-1))[0].target.file, 'input_01.' + type);
    assert.equal(originalFor({ ...docs[0], name: 'result_01.' + type }, docs, rules), docs[0]);
  });
test('legacy preview rejects renamed modern workbooks, malformed input and oversized sheets', () => {
  assert.throws(() => parsePreview('Fake.xls', sample('xlsx')));
  assert.throws(() => parsePreview('Bad.xls', new Uint8Array(512)));
  const book = utils.book_new();
  utils.book_append_sheet(
    book,
    utils.aoa_to_sheet(Array.from({ length: 5001 }, () => [1])),
    'Tall',
  );
  assert.throws(() =>
    parsePreview('Tall.xls', new Uint8Array(write(book, { type: 'array', bookType: 'xls' }))),
  );
});
