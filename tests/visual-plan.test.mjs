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
  format: 'sfdt',
  bytes: 2,
};
const excel = { id: 'x', name: 'Source.xlsx', format: 'spreadsheet', bytes: 2 };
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

import { visualAnswers } from '../src/desktop/visualPlan.ts';
import { liveQuestions } from '../src/desktop/visualQuestions.ts';
import { responseFor } from '../src/features/workflows/visual/questions.ts';

test('visual instructions and answers map highlighted sources to exact input coordinates', () => {
  const docs = [excel, word];
  const text = 'Read [Source.xlsx · Totals · Z1:AE2] and [Source.docx · 17]';
  const linked = { ...rule, text, sources: [...rule.sources, rule.target] };
  const prompt = visualMessage(docs, [linked]);
  assert.ok(prompt.startsWith('AI Inspect visual v1\n'));
  assert.ok(!prompt.includes('Source.'));
  const message = visualAnswers(docs, [{ text: 'Yes', sources: [] }, linked], false);
  const { answers } = JSON.parse(message);
  assert.deepEqual(answers[0], { question: 1, answer: 'Yes', sources: [] });
  assert.equal(answers[1].answer, 'Read [source 1] and [source 2]');
  assert.equal(answers[1].sources[0].range, 'Z1:AE2');
  assert.equal(answers[1].sources[1].startOffset, '0;1;7');
  assert.equal(visualAnswers(docs, [{ text: 'Yes', sources: [] }], true), 'Yes');
});
test('legacy question links use submitted selections, with a manual fallback for older jobs', () => {
  const execution = { question: 'id', summary: 'Ask', outputs: [] };
  const legacy = liveQuestions(execution, [rule], false);
  assert.equal(legacy[0].prompt, 'Ask');
  assert.deepEqual(legacy[0].locations, []);
  const questions = liveQuestions(
    {
      ...execution,
      questions: [
        { instructionIndex: 0, prompt: 'Which?', options: ['A', 'B'] },
        { instructionIndex: 42, prompt: 'Why?', options: [] },
      ],
    },
    [rule],
    true,
  );
  assert.deepEqual(
    questions[0].locations.map((l) => l.pick),
    [rule.target, ...rule.sources],
  );
  assert.deepEqual(questions[1].locations, []);
  assert.deepEqual(
    responseFor(questions[0], { choice: 1, sources: [rule.target], text: 'unused' }),
    { text: 'B', sources: [] },
  );
  assert.equal(responseFor(questions[1], { choice: 'manual', text: '  ', sources: [] }), undefined);
});

import { visualQuestions } from '../src/desktop/workflow.ts';
test('issue evidence replaces inferred links and stays scoped to the current slide and ordered inputs', () => {
  const docs = [
    excel,
    { ...excel, name: 'Source (2).xlsm' },
    { ...word, name: 'Notes.docx' },
    { ...excel, name: 'Archive.xls' },
  ];
  const first = { file: 'input_02.xlsm', sheet: "North's ! 2", cell: 'AA37' };
  const second = { file: 'input_04.xls', sheet: 'Earlier', cell: 'XFD1048576' };
  const quote = { file: 'input_03.docx', quote: 'Item [37]', occurrence: 2 };
  const invalid = [
    null,
    { ...first, file: '../input_02.xlsm' },
    { ...first, file: 'input_09.xlsm' },
    { ...first, cell: 'XFE1' },
    { ...first, cell: 'XFD1048577' },
    { ...first, cell: 'A0' },
    { ...first, cell: 'A1', url: 'https://example.invalid' },
    { ...quote, file: 'input_01.xlsx' },
    { ...quote, occurrence: 0 },
  ];
  const base = { prompt: 'Which record?', instructionIndex: 0, options: ['A', 'B'] };
  const questions = visualQuestions.parse([
    {
      ...base,
      issues: [...invalid, first, ...Array(36).fill({ ...first, cell: 'D3' }), second, quote],
    },
    { ...base, issues: [{ ...first, cell: 'B5' }] },
    { ...base, issues: invalid },
    base,
  ]);
  const slides = liveQuestions({ question: 'id', questions }, [rule], false, docs);
  assert.deepEqual(
    slides[0].locations.map((l) => l.pick),
    [
      range(first.sheet, 26, 36, 26, 36, docs[1].name),
      range(second.sheet, 16383, 1048575, 16383, 1048575, docs[3].name),
      { ...field(docs[2].name, quote.quote, 0), occurrence: 2 },
    ],
  );
  assert.equal(slides[1].locations[0].pick.label, first.sheet + ' · B5');
  assert.deepEqual(slides[2].locations, []);
  assert.match(slides[2].detail, /No exact/);
  assert.equal(slides[2].options.length, 2);
  assert.deepEqual(
    slides[3].locations.map((l) => l.pick),
    [rule.target, ...rule.sources],
  );
  assert.equal(
    liveQuestions({ question: 'id', questions }, [rule], true, docs)[0].locations[0].name,
    'Problem 1',
  );
});
