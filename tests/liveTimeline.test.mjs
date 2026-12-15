import assert from 'node:assert/strict';
import test from 'node:test';
import { liveTimeline } from '../src/desktop/liveTimeline.ts';
import { progressStage } from '../src/desktop/contract.ts';
import { approvedRail } from '../src/shared/railSettings.ts';

const running = (...stages) => ({
  stage: 'running',
  progress: stages.map((stage, i) => ({ stage, seq: i + 1, at: 4 })),
});

test('confirmed stages stay distinct, localized and unchanged through quiet periods', () => {
  for (const stage of progressStage.options) {
    const status = running('initializing', 'planning', stage, stage);
    const first = liveTimeline('replyWait', status, 5, false, false);
    assert.deepEqual(first, liveTimeline('replyWait', status, 900, false, false));
    assert.deepEqual(
      first.history.map((row) => row.id),
      [2, 3],
    );
    assert.equal(first.current.id, 4);
    assert.notEqual(
      first.current.text,
      liveTimeline('replyWait', status, 5, false, true).current.text,
    );
    assert.deepEqual(first.upcoming, []);
  }
  assert.equal(approvedRail.replyWait, 'lift');
});

test('trial rails separate plans, cancellations and completion from confirmed history', () => {
  for (const screen of ['setupWait', 'reviewWait']) {
    assert.equal(approvedRail[screen], 'trace');
    const status = running('initializing', 'planning', 'trial', 'repairing');
    const active = liveTimeline(screen, status, 30, false, false);
    assert.equal(active.history.length, 3);
    assert.ok(active.upcoming.length);
    assert.equal(active.current.title, 'Revising the approach');
    for (const done of [false, true]) {
      const result = liveTimeline(
        screen,
        done ? status : { ...status, stage: 'stopping' },
        40,
        done,
        false,
      );
      assert.deepEqual(result.history, [...active.history, active.current]);
      assert.equal(result.current.at, 40);
      assert.deepEqual(result.upcoming, []);
      assert.equal(result.done, done);
    }
    assert.equal(liveTimeline(screen, running(), 900, false, false).current.title, 'In progress');
  }
  assert.deepEqual(liveTimeline('reviewWait', running('comparing'), 15, false, false).upcoming, [
    'Review results',
  ]);
});
