import test from 'node:test';
import assert from 'node:assert/strict';
import { recentViewers, idleCandidate } from '../src/desktop/viewerPolicy.ts';
import { rememberPosition, restoreScroll, restoreWorkbook } from '../src/desktop/viewerPosition.ts';

const MiB = 1024 ** 2;
const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((id) => ({ id, bytes: MiB }));
test('recent viewers obey count, weight and pressure independently', () => {
  assert.deepEqual(recentViewers(b, [a, b, c], false), [b, a, c]);
  assert.deepEqual(recentViewers(d, [b, a, c], false), [d, b, a]);
  assert.deepEqual(recentViewers(a, [b, c], true), [a]);
  const large = { id: 'large', bytes: 23 * MiB };
  assert.deepEqual(recentViewers(large, [b, c], false), [large, b]);
  assert.deepEqual(recentViewers(a, [large, b], false), [a, large]);
  assert.deepEqual(recentViewers({ ...large, bytes: 32 * MiB }, [a, b], false).length, 1);
});
test('idle work can only fill spare capacity with the next small preview', () => {
  const large = { id: 'large', bytes: 23 * MiB };
  assert.equal(idleCandidate([a, b], a, [a]), b);
  assert.equal(idleCandidate([a, b], a, [a, b]), undefined);
  assert.equal(idleCandidate([a, b], a, [a, c, d]), undefined);
  assert.equal(idleCandidate([a, large], a, [a]), undefined);
  assert.equal(idleCandidate([a, b], a, [a, large]), undefined);
});
test('restore sheet 20, selected range, scroll and Word offsets after eviction', () => {
  const position = {};
  const sheets = Array.from({ length: 20 }, (_, i) => ({
    selectedRange: 'A1:D' + (i + 1),
    topLeftCell: 'A1',
  }));
  const vertical = { scrollTop: 321 },
    horizontal = { scrollLeft: 123 };
  const grid = {
    sheets,
    activeSheetIndex: 19,
    getMainContent: () => ({ parentElement: vertical }),
    getScrollElement: () => horizontal,
  };
  rememberPosition(position, null, grid);
  const fresh = { sheets: sheets.map(() => ({})) };
  restoreWorkbook(fresh, position);
  assert.equal(fresh.activeSheetIndex, 19);
  assert.equal(fresh.sheets[19].selectedRange, 'A1:D20');
  vertical.scrollTop = 0;
  horizontal.scrollLeft = 0;
  restoreScroll(position, null, grid);
  assert.equal(vertical.scrollTop, 321);
  assert.equal(horizontal.scrollLeft, 123);
  const editor = { selection: { start: {}, end: {}, startOffset: '0;0;2', endOffset: '0;0;7' } };
  rememberPosition(position, editor, null);
  assert.deepEqual(position.word, { start: '0;0;2', end: '0;0;7' });
});
