import test from 'node:test';
import assert from 'node:assert/strict';
import { correctionDraft, changedSpan } from '../src/features/workflows/differences.ts';

test('differences preserve combining marks, literal markup and deletions', () => {
  assert.deepEqual(changedSpan('Tank passivation procedure - 70%', 'Tank passivation - 70%'), [
    'Tank passivation ',
    'procedure ',
    '- 70%',
  ]);
  assert.deepEqual(changedSpan('ačb', 'aćb'), ['a', 'č', 'b']);
  assert.deepEqual(changedSpan('a\u0301', 'a'), ['', 'a\u0301', '']);
  assert.deepEqual(changedSpan('✔️', '✔'), ['', '✔️', '']);
  assert.deepEqual(changedSpan('<tag>', null), ['', '<tag>', '']);
  assert.deepEqual(changedSpan('aaa', 'aaaa'), ['aaa', '', '']);
});
test('correction drafts use only findings from failed cases, never paths, tokens or reference names', () => {
  const item = {
    output: 'report.docx',
    reference: 'private.docx',
    match: false,
    differences: ['T1 R2 C3'],
    details: [{ location: 'T1 R2 C3', expected: '100', generated: null }],
    token: 'private',
  };
  const prompt = correctionDraft([[{ ...item, match: true, output: 'passed.xlsx' }], [item]], 'en');
  assert.match(prompt, /Case 2 · report.docx/);
  assert.match(prompt, /Expected "100" · Generated missing/);
  assert.doesNotMatch(prompt, /private|passed|Case 1/);
  assert.match(correctionDraft([[item]], 'hr'), /Očekivano/);
  assert.match(
    correctionDraft([[{ match: false, output: 'image.png' }]], 'en'),
    /Different file bytes/,
  );
  const many = correctionDraft(
    Array.from({ length: 10 }, () => Array(64).fill(item)),
    'en',
  );
  assert.ok(many.length < 9000);
  assert.match(many, /Case 10/);
  assert.match(many, /omitted/);
});
