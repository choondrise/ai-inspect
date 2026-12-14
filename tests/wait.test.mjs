import assert from 'node:assert/strict';
import test from 'node:test';
import { simulatedTimeline } from '../src/features/workflows/simulatedUpdates.ts';
import { currentChoices } from '../src/features/review/waitOptions.ts';
import { savedChoices } from '../src/features/review/content.ts';

test('rails keep confirmed messages, localize events and preserve quiet periods', () => {
  for (const [screen, events] of [
    ['replyWait', [0, 6, 11, 16, 22]],
    ['setupWait', [0, 5, 9, 12, 18, 60, 80]],
    ['reviewWait', [0, 3, 6, 10, 14]],
  ]) {
    for (const [index, at] of events.entries()) {
      const { current, history, source } = simulatedTimeline(screen, at, false);
      assert.equal(current.at, at);
      assert.equal(source, screen === 'reviewWait' ? 'server' : 'codex');
      assert.deepEqual(
        history.map((entry) => entry.at),
        events.slice(screen === 'replyWait' ? Math.max(0, index - 2) : 0, index),
      );
      if (at) assert.notEqual(simulatedTimeline(screen, at - 1, false).current.at, at);
      assert.notEqual(current.text, simulatedTimeline(screen, at, true).current.text);
    }
    assert.equal(simulatedTimeline(screen, 300, false).current.at, events.at(-1));
  }
});
test('plans distinguish expected stages from retries and user decisions', () => {
  assert.deepEqual(simulatedTimeline('replyWait', 0, false).upcoming, []);
  assert.deepEqual(simulatedTimeline('setupWait', 0, false).upcoming, [
    'Test the workflow',
    'Check against the example',
    'Choose test files',
  ]);
  assert.equal(simulatedTimeline('setupWait', 60, false).upcoming[0], 'Test again');
  assert.deepEqual(simulatedTimeline('reviewWait', 14, false).upcoming, ['Review results']);
});
test('old picks remain except for retired feedback designs', () => {
  const old = { catalog: 'list', author: 'review', settings: 'rows' };
  assert.deepEqual(
    savedChoices.parse(
      currentChoices({ ...old, replyWait: 'slide', setupWait: 'panel', reviewWait: 'note' }, true),
    ),
    old,
  );
  const mixed = { ...old, setupWait: 'lift', reviewWait: 'trace', replyWait: 'fade' };
  assert.deepEqual(savedChoices.parse(currentChoices(mixed)), mixed);
  assert.equal(savedChoices.safeParse({ ...mixed, setupWait: 'unknown' }).success, false);
});

test('completed rails freeze the final event and remove every future step', () => {
  for (const screen of ['replyWait', 'setupWait', 'reviewWait']) {
    const timeline = simulatedTimeline(screen, 28, false, true);
    assert.equal(timeline.done, true);
    assert.deepEqual(timeline.upcoming, []);
    assert.equal(timeline.current.at, 28);
    assert.equal(timeline.history.length, screen === 'replyWait' ? 2 : 5);
    assert.notEqual(
      timeline.current.title,
      simulatedTimeline(screen, 28, true, true).current.title,
    );
  }
});
