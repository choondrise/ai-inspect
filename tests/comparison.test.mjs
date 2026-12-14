import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { commands } from '../src/desktop/contract.ts';
import {
  availableRules,
  selectedRules,
  confirmsRules,
  evidence,
} from '../src/features/workflows/comparison.ts';
import { comparisonDetail } from '../src/features/workflows/comparisonText.ts';
import { language } from '../src/shared/localization.ts';

const proposed = ['word-body', 'word-tables', 'word-headers', 'excel-cells', 'images'];
const pair = {
  output: 'report.docx',
  comparison: ['word-tables'],
  match: false,
  exact: false,
  differences: ['Body / T2 R13 C1'],
};

test('comparison choices are restricted to relevant content and cannot check only images', () => {
  assert.deepEqual(availableRules(['report.docx', 'book.XLSX']), proposed);
  assert.deepEqual(availableRules(['old.doc', 'macro.xlsm', 'notes.pdf']), []);
  assert.deepEqual(selectedRules(['report.docx'], proposed), [
    'word-body',
    'word-tables',
    'word-headers',
    'images',
  ]);
  assert.deepEqual(selectedRules(['report.docx'], ['excel-cells', 'images']), []);
  assert.deepEqual(selectedRules(['book.xlsx'], proposed), ['excel-cells', 'images']);
  assert.deepEqual(selectedRules(['notes.txt'], proposed), []);
});

test('IPC accepts only bounded comparison presets and locations', () => {
  const valid = (comparison) =>
    commands.safeParse({
      action: 'workflow',
      operation: {
        kind: 'trial',
        id: randomUUID(),
        files: [randomUUID()],
        references: [null],
        comparison,
      },
    }).success;
  for (const value of [undefined, [], proposed]) assert.ok(valid(value));
  for (const value of [
    null,
    'word-body',
    ['unknown'],
    ['word-body', 'word-body'],
    [{ script: 'bad' }],
  ])
    assert.equal(valid(value), false);
  for (const differences of [[''], ['a'.repeat(121)], Array(11).fill('cell')])
    assert.equal(evidence.safeParse({ ...pair, differences }).success, false);
});

test('a content review must confirm the requested rules and report consistent results', () => {
  const request = ['word-tables', 'excel-cells'];
  assert.ok(confirmsRules(pair, request));
  assert.ok(confirmsRules({ ...pair, match: true, differences: [] }, request));
  assert.ok(confirmsRules({ output: 'notes.txt', match: true }, request));
  for (const change of [
    { match: true },
    { exact: true },
    { comparison: undefined },
    { comparison: ['word-body'] },
    { differences: [] },
    { exact: undefined },
  ])
    assert.equal(confirmsRules({ ...pair, ...change }, request), false);
  assert.equal(confirmsRules(pair, []), false);
});

test('review reports content matches separately from identical bytes and localizes cell locations', () => {
  assert.match(comparisonDetail(pair, language('en')), /Body \/ T2 R13 C1/);
  assert.match(
    comparisonDetail({ ...pair, differences: ['Sheet 1 A2'] }, language('hr')),
    /List 1 A2/,
  );
  const match = comparisonDetail({ ...pair, match: true, differences: [] }, language('en'));
  assert.match(match, /Selected checks passed/);
  assert.match(match, /Different bytes/);
  assert.doesNotMatch(match, /Exact match/);
});

test('only bounded excerpts tied to failed locations reach the renderer', () => {
  const item = { location: pair.differences[0], expected: 'A', generated: null };
  const valid = { ...pair, details: [item] };
  assert.ok(confirmsRules(valid, pair.comparison));
  assert.equal(evidence.safeParse(valid).success, true);
  for (const change of [
    { generated: 'x'.repeat(121) },
    { expected: 5 },
    { command: 'fake' },
    { generated: '\u202eabc' },
    { expected: null },
  ])
    assert.equal(evidence.safeParse({ ...pair, details: [{ ...item, ...change }] }).success, false);
  for (const change of [
    { details: [item, item] },
    { differences: ['Sheet 1 A2'] },
    { match: true, differences: [] },
    { comparison: [] },
  ])
    assert.equal(
      confirmsRules({ ...valid, ...change }, change.comparison ?? pair.comparison),
      false,
    );
  assert.doesNotMatch(comparisonDetail(valid, language('en'), false), /T2 R13/);
});
