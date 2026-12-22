import test from 'node:test';
import assert from 'node:assert/strict';
import { jumpTarget, revealRange, revealWord, selectionKey } from '../src/desktop/viewerJump.ts';
import { range } from '../src/features/workflows/visual/selection.ts';
const target = range("O'Brien ! 2", 26, 99, 29, 110, 'North.xlsx');
test('Reference clicks navigate without a draft, survive cold starts and repeat after manual scrolling', () => {
  const position = { active: selectionKey(target) };
  const jump = { target, sequence: 1 };
  assert.equal(jumpTarget('South.xlsx', {}, undefined, jump), undefined);
  assert.equal(jumpTarget(target.file, position, undefined, jump), target);
  assert.equal(jumpTarget(target.file, position, undefined, jump), undefined);
  assert.equal(jumpTarget(target.file, position, target, { target, sequence: 2 }), target);
  assert.equal(jumpTarget(target.file, position, target, undefined), undefined);
  assert.equal(jumpTarget(target.file, position, { ...target, x: 2 }, undefined)?.x, 2);
});
test('Excel waits for exact worksheet binding then selects the full range once, dropping stale requests', () => {
  const listeners = new Set();
  const addresses = [];
  let mounted = true;
  const grid = {
    sheets: [{ name: 'Other' }, { name: target.sheet }],
    activeSheetIndex: 0,
    getScrollElement: () => ({}),
    element: { contains: () => mounted },
    addEventListener(event, handler) {
      assert.equal(event, 'dataBound');
      listeners.add(handler);
    },
    removeEventListener(event, handler) {
      assert.equal(event, 'dataBound');
      listeners.delete(handler);
    },
    goTo(address) {
      addresses.push(address);
    },
    dataBind() {},
  };
  const cancel = revealRange(grid, target);
  assert.equal(grid.activeSheetIndex, 1);
  assert.deepEqual(addresses, []);
  const stale = [...listeners][0];
  cancel();
  stale();
  assert.deepEqual(addresses, []);
  grid.activeSheetIndex = 0;
  revealRange(grid, target);
  for (const callback of listeners) callback();
  assert.equal(listeners.size, 0);
  revealRange(grid, target);
  revealRange(grid, { ...target, sheet: 'missing' });
  assert.deepEqual(addresses, ['AA100:AD111', 'AA100:AD111']);
  mounted = false;
  revealRange(grid, target);
  for (const callback of listeners) callback();
  assert.equal(addresses.length, 2);
  mounted = true;
  for (const callback of listeners) callback();
  assert.equal(addresses.length, 3);
  assert.equal(listeners.size, 0);
});
test('Word repeats exact hierarchical offsets and scrolls to the first line even if selected already', () => {
  const calls = [];
  const selection = {
    start: { offset: 9 },
    end: { offset: 11 },
    select: (a, b) => calls.push([a, b]),
  };
  const documentHelper = {
    scrollToPosition: (start, end) => calls.push([start.offset, end.offset]),
  };
  const picked = { startOffset: '0;3;0;1;0;9', endOffset: '0;3;0;1;0;11' };
  revealWord({ selection, documentHelper }, picked);
  revealWord({ selection, documentHelper }, picked);
  assert.deepEqual(calls, [
    [picked.startOffset, picked.endOffset],
    [9, 9],
    [picked.startOffset, picked.endOffset],
    [9, 9],
  ]);
});

test('Word issues select a literal occurrence, clear search and restore the old selection on a miss', () => {
  const calls = [];
  const selection = {
    startOffset: '0;0;1',
    endOffset: '0;0;2',
    text: 'Value [37]',
    select: (...a) => calls.push(a),
  };
  const results = { length: 2, index: 0, clear: () => calls.push('clear') };
  const editor = {
    selection,
    search: { searchResults: results, findAll: (...a) => calls.push(a) },
    documentHelper: { scrollToPosition: () => calls.push('scroll') },
  };
  const p = { occurrence: 2, label: selection.text };
  assert.equal(revealWord(editor, p), true);
  assert.equal(results.index, 1);
  assert.deepEqual(calls, [[selection.text, 'CaseSensitive'], 'scroll', 'clear']);
  assert.equal(revealWord(editor, { ...p, occurrence: 3 }), false);
  assert.deepEqual(calls.slice(-2), [['0;0;1', '0;0;2'], 'clear']);
});
