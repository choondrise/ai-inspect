import assert from 'node:assert/strict';
import test from 'node:test';
import {
  newDraft,
  draftTitle,
  hasContent,
  switchDraft,
  updateDraft,
} from '../src/features/workflows/drafts.ts';
import { workflowDetails } from '../src/features/workflows/model.ts';

test('only meaningful drafts survive switching, including queued files and unsent prompts', () => {
  const empty = newDraft(0);
  const file = { ...newDraft(1), attachments: [{ id: 'a', name: 'A.xlsx' }] };
  const prompt = { ...newDraft(2), draftMessage: '  First\n draft  ' };
  assert.equal(hasContent(empty), false);
  assert.equal(draftTitle(file), 'A.xlsx');
  assert.equal(draftTitle(prompt), 'First draft');
  const list = switchDraft(switchDraft([empty], file), prompt);
  assert.deepEqual(list, [prompt, file]);
  assert.deepEqual(switchDraft(list, file), [file, prompt]);
});
test('late responses update only their original draft and never restore deleted drafts', () => {
  const current = newDraft(1);
  const other = { ...newDraft(2), title: 'Renamed' };
  const updated = updateDraft([current, other], 2, {
    messages: [{ role: 'Assistant', text: 'Done' }],
  });
  assert.equal(draftTitle(updated[1]), 'Renamed');
  assert.equal(updated[1].messages.length, 1);
  assert.equal(updated[0], current);
  assert.deepEqual(updateDraft([current], 2, { turn: 'idle' }), [current]);
});
test('workflow metadata requires valid fields and cannot replace execution settings', () => {
  const details = { name: 'Review', description: 'Example', icon: 'Folder', iconColor: 'Purple' };
  assert.deepEqual(workflowDetails.parse({ ...details, name: ' Review ', outputs: [] }), details);
  for (const key of Object.keys(details))
    assert.equal(workflowDetails.safeParse({ ...details, [key]: ' ' }).success, false);
});
