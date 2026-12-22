import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Reports } from '../electron/report.ts';
import { verifyResult } from '../electron/jobs.ts';
import { digest, Problem } from '../electron/network.ts';
import { commands } from '../src/desktop/contract.ts';
import { savedCard } from '../src/desktop/workflow.ts';

const id = randomUUID();
function manifest(names) {
  const outputs = names.map((name) => ({ name, sha256: digest('demo'), size: 4 }));
  return { id, resultHash: digest(JSON.stringify(outputs)), outputs };
}
test('batch outputs are bounded, case insensitive and safe on Windows', () => {
  const batch = Array.from({ length: 48 }, (_, i) => 'item_' + i + '.txt');
  assert.equal(verifyResult(manifest(batch)).outputs.length, 48);
  for (const names of [
    ['../file.txt'],
    ['CON.txt'],
    ['Lpt1.pdf'],
    ['A.docx', 'a.docx'],
    ['setup.exe'],
    [...batch, ...batch],
  ]) {
    assert.throws(() => verifyResult(manifest(names)));
  }
  assert.throws(() => verifyResult({ ...manifest(batch), resultHash: 'a'.repeat(64) }));
  assert.ok(
    savedCard.safeParse({
      id,
      version: 1,
      definitionHash: digest('abc'),
      conditions: 'plain text',
      name: 'Batch',
      inputs: batch.slice(0, 7).map((name) => ({ name })),
      outputs: batch,
    }).success,
  );
});
test('workflow IPC rejects paths, code, missing metadata, invalid IDs and unbounded turns', () => {
  const chat = { kind: 'chat', text: 'Question', files: [] };
  const valid = (operation) => commands.safeParse({ action: 'workflow', operation }).success;
  assert.ok(valid(chat));
  for (const op of [
    { ...chat, script: 'forbidden' },
    { ...chat, files: ['/tmp/doc.txt'] },
    { ...chat, text: ' ' },
    { ...chat, text: 'a'.repeat(12001) },
    { kind: 'edit', id, details: {} },
    { kind: 'download', id, index: 64 },
    { kind: 'publish', id, name: '', override: '' },
  ])
    assert.equal(valid(op), false);
});
function runner(handle, formats) {
  const calls = [];
  const jobs = new Reports({
    call: async (path, options = {}) => {
      calls.push(path);
      if (path === '/health') return { status: 'ok', activeJob: null };
      if (path === '/capabilities')
        return {
          inputFormats: formats,
          inspectionReportVersion: 1,
          inspectionWorkflows: [],
          uploadVersion: 2,
          availableInputBytes: 100,
          chunkBytes: 1024,
        };
      if (path === '/jobs') return { id, scriptHash: digest(options.body.script) };
      return handle(path, options, jobs);
    },
  });
  return { calls, jobs };
}
const turn = { script: JSON.stringify({ kind: 'author-chat-v1', prompt: 'hello' }), inputs: [] };
test('transient status loss retries only the read and never resubmits', async () => {
  let polls = 0;
  const { calls, jobs } = runner((path) => {
    if (path.endsWith('/start')) return {};
    if (!polls++) throw Object.assign(new Error(), { code: 'ECONNRESET' });
    return { ...manifest([]), state: 'ready' };
  });
  await jobs.submit(turn);
  assert.equal(polls, 2);
  assert.equal(calls.filter((p) => p.endsWith('/start')).length, 1);
});
test('loss of status or a different response ID cannot be mistaken for success', async () => {
  for (const data of [null, { ...manifest([]), state: 'ready', id: randomUUID() }]) {
    const { jobs, calls } = runner((path) => {
      if (path.endsWith('/start')) return {};
      if (!data) throw new Error('offline');
      return data;
    });
    await assert.rejects(jobs.submit(turn), /status unknown/);
    assert.equal(calls.filter((p) => p.endsWith('/start')).length, 1);
    assert.equal(jobs.status.stage, 'idle');
  }
});
test('stop reconciles a lost cancellation response and distinguishes late or unknown results', async () => {
  for (const [state, reason] of [
    ['cancelled', /Run cancelled/],
    ['ready', /finished before/],
    ['unknown', /could not be confirmed/],
  ]) {
    const { jobs, calls } = runner((path, _, app) => {
      if (path.endsWith('/start')) {
        app.stop();
        throw new Error('interrupted');
      }
      if (path.endsWith('/cancel')) throw new Error('response lost');
      return { id, state };
    });
    await assert.rejects(jobs.submit(turn), reason);
    assert.equal(calls.filter((p) => p.endsWith('/cancel')).length, 1);
    assert.equal(jobs.status.stage, 'idle');
  }
});
test('signed out authoring gives a specific error without starting another job', async () => {
  const { jobs } = runner((path) =>
    path.endsWith('/start') ? {} : { id, state: 'failed', failure: 'LoginRequired' },
  );
  await assert.rejects(jobs.submit(turn), {
    message: /Sign in to ChatGPT/,
    account: { state: 'signedOut' },
  });
  assert.equal(jobs.status.stage, 'idle');
});
test('stopped, corrupt and expired downloads leave no files and allow download-only retry', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'inspect-download-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'report.txt');
  let mode = 'stop';
  const { jobs, calls } = runner(async (path, options, app) => {
    if (path.endsWith('/approve')) {
      if (mode === 'expired') throw new Problem('Expired');
      return {};
    }
    await options.receive(Buffer.from(mode === 'bad' ? 'junk' : 'demo'));
    if (mode === 'stop') app.stop();
  });
  const result = manifest(['report.txt']);
  for (const [action, pattern] of [
    ['stop', /stopped/],
    ['bad', /verification/],
    ['expired', /Expired/],
  ]) {
    mode = action;
    await assert.rejects(jobs.download(result, 0, file), pattern);
    assert.deepEqual(await readdir(dir), []);
  }
  mode = 'ok';
  await jobs.download(result, 0, file);
  assert.equal(await readFile(file, 'utf8'), 'demo');
  assert.equal(
    calls.some((p) => p.endsWith('/start')),
    false,
  );
});
test('bounded server errors distinguish repeated failures and resources without displaying raw messages', async () => {
  for (const [failure, expected] of [
    ['RepeatedCandidate', /same failing solution/],
    ['HostMemoryReserve', /memory/],
    ['CommandTimeout', /time limit/],
    ['RequiredModelUnavailable', /model/],
    ['BuiltinBypassProbeFailed', /isolation/],
    ['CanaryChanged', /isolation/],
    ['IsolationCheckUnavailable', /isolation/],
    ['WorkerOom', /memory/],
    ['unknown', /could not complete/],
  ]) {
    const { jobs, calls } = runner((path) =>
      path.endsWith('/start')
        ? {}
        : { id, state: 'failed', failure, failureMessage: 'do not expose this' },
    );
    await assert.rejects(
      jobs.submit(turn),
      (error) => expected.test(error.message) && !error.message.includes('expose'),
    );
    assert.equal(calls.filter((p) => p.endsWith('/start')).length, 1);
  }
});

test('repair, rollback and sign-in use closed typed IPC requests', () => {
  const valid = (operation) => commands.safeParse({ action: 'workflow', operation }).success;
  const login = { kind: 'account', action: 'start', session: id };
  const repair = { kind: 'chat', repair: id, files: [], text: 'Handle the same field on page two' };
  const rollback = { kind: 'rollback', id, version: 2 };
  for (const op of [login, repair, rollback]) assert.ok(valid(op));
  for (const op of [
    { ...login, token: 'bad' },
    { ...login, action: 'logout' },
    { ...login, session: 'bad' },
    { ...repair, repair: '../path' },
    { ...rollback, version: 1 },
    { ...rollback, version: 2.5 },
  ])
    assert.equal(valid(op), false);
});
test('a repair starts a single new job against the failed run without uploading other files', async () => {
  const source = randomUUID();
  const { jobs, calls } = runner((path, options) => {
    if (path === '/jobs/' + source + '/repair-workflow') {
      assert.equal(options.body.message, 'Fix the date');
      return { id, scriptHash: digest('repair') };
    }
    if (path.endsWith('/start')) return {};
    return { ...manifest(['output.txt']), state: 'ready' };
  });
  assert.equal((await jobs.submit({ repair: source, message: 'Fix the date' })).id, id);
  assert.deepEqual(calls, [
    '/health',
    '/jobs/' + source + '/repair-workflow',
    '/jobs/' + id + '/start',
    '/jobs/' + id,
  ]);
});
test('failed jobs only surface the known repair diagnostic and job handle', async () => {
  const { jobs } = runner((path) =>
    path.endsWith('/start')
      ? {}
      : { id, state: 'failed', failure: 'SavedWorkflowFailed', failureDetails: ['private'] },
  );
  await assert.rejects(
    jobs.submit(turn),
    (error) => error.id === id && !error.message.includes('private'),
  );
});

test('a server downgrade blocks content comparison before reservation', async () => {
  const { jobs, calls } = runner(() => {
    throw Error('unexpected upload');
  });
  await assert.rejects(
    jobs.submit({ ...turn, requiresComparison: true }),
    /Comparison unavailable/,
  );
  assert.equal(calls.includes('/jobs'), false);
  assert.equal(calls.includes('/v2/uploads'), false);
});

test('status transport preserves ordered bounded progress without trusting broker text', async () => {
  const { updateProgress } = await import('../electron/jobProgress.ts');
  const first = { seq: 1, stage: 'planning', at: 0 };
  const second = { seq: 2, stage: 'checking-result', at: 0 };
  const progress = [first, second, { seq: 3, stage: 'repairing', at: 1 }];
  const initial = { stage: 'running', runStartedAt: 12345 };
  const accepted = updateProgress(initial, progress);
  assert.deepEqual(accepted, { ...initial, progress });
  assert.notEqual(accepted.progress, progress);
  for (const bad of [
    undefined,
    null,
    {},
    [],
    [first],
    [...progress, { seq: 4, stage: 'unknown', at: 2 }],
    [{ ...first, seq: 4, at: -1 }],
    [{ ...first, seq: 4, at: 1.5 }],
    [{ ...first, seq: 4, at: 90000 }],
    [{ ...first, seq: 4, at: 2, message: 'private' }],
    [
      { ...first, seq: 5, at: 2 },
      { ...second, seq: 4, at: 2 },
    ],
    [
      { ...first, seq: 4, at: 3 },
      { ...second, seq: 5, at: 2 },
    ],
    [
      { ...first, seq: 4, at: 3 },
      { ...second, seq: 4, at: 3 },
    ],
    [{ ...first, seq: 4, at: 0 }],
    [{ ...first, seq: Number.MAX_SAFE_INTEGER + 1, at: 1 }],
    Array.from({ length: 129 }, (_, index) => ({ ...first, seq: index + 1, at: index })),
  ])
    assert.equal(updateProgress(accepted, bad), accepted);
  const stopped = { ...accepted, stage: 'stopping' };
  assert.equal(updateProgress(stopped, [...progress, { seq: 4, stage: 'trial', at: 2 }]), stopped);
});

test('one poll stream carries progress to the terminal reply and clears it before the next task', async () => {
  const progress = [{ seq: 1, stage: 'initializing', at: 0 }];
  let polls = 0;
  const { jobs, calls } = runner((path, _, app) => {
    if (path.endsWith('/start')) return {};
    assert.equal(path, '/jobs/' + id);
    polls++;
    if (polls === 1) return { id, state: 'running', progress };
    if (polls === 2) {
      assert.deepEqual(app.status.progress, progress);
      return {
        ...manifest([]),
        state: 'ready',
        progress: [...progress, { seq: 2, stage: 'comparing', at: 0 }],
      };
    }
    assert.equal(app.status.progress, undefined);
    return { ...manifest([]), state: 'ready' };
  });
  const result = await jobs.submit(turn);
  assert.equal(result.status.progress.at(-1).stage, 'comparing');
  assert.ok(Number.isSafeInteger(result.status.runStartedAt));
  assert.deepEqual(jobs.status, { stage: 'idle' });
  const legacy = await jobs.submit(turn);
  assert.equal(legacy.status.progress, undefined);
  assert.ok(calls.every((path) => !path.includes('events')));
});

test('stopping retains the last event and discards a late successful poll', async () => {
  const progress = [{ seq: 1, stage: 'planning', at: 0 }];
  let polls = 0;
  const { jobs, calls } = runner((path, _, app) => {
    if (path.endsWith('/start') || path.endsWith('/cancel')) return {};
    if (++polls === 1) return { id, state: 'running', progress };
    if (polls === 2) {
      app.stop();
      assert.equal(app.status.stage, 'stopping');
      assert.deepEqual(app.status.progress, progress);
      return {
        ...manifest([]),
        state: 'ready',
        progress: [...progress, { seq: 2, stage: 'responding', at: 1 }],
      };
    }
    return { id, state: 'cancelled' };
  });
  await assert.rejects(jobs.submit(turn), /Run cancelled/);
  assert.equal(calls.filter((path) => path.endsWith('/cancel')).length, 1);
  assert.deepEqual(jobs.status, { stage: 'idle' });
});

test('deletion targets exactly one known project or versioned saved workflow', () => {
  const valid = (target) =>
    commands.safeParse({ action: 'workflow', operation: { kind: 'delete', target } }).success;
  for (const target of [{ project: 'PIREKO' }, { project: 'WE_KR' }, { id, version: 1 }])
    assert.ok(valid(target));
  for (const target of [
    {},
    { id },
    { id, version: 0 },
    { id, version: 1.1 },
    { id, version: 2, project: 'PIREKO' },
    { id: '../other', version: 1 },
    { project: 'WE_KR?version=2' },
    { project: 'PIREKO', path: '/jobs' },
  ])
    assert.ok(!valid(target));
});

test('server capability refusal stops XLSM before upload reservation', async () => {
  const { jobs, calls } = runner(() => assert.fail('unexpected request'), ['docx', 'xls', 'xlsx']);
  await assert.rejects(
    jobs.submit({
      script: JSON.stringify({ kind: 'document-prompt-v1', prompt: 'Update' }),
      inputs: [
        {
          name: 'input_01.xlsm',
          file: { name: 'Example.xlsm', bytes: Buffer.from('example'), size: 7 },
        },
      ],
    }),
    /Excel format/,
  );
  assert.ok(!calls.includes('/v2/uploads'));
});

test('clarifications use the last turn and preserve bounded guidance independently of fallback text', async () => {
  const question = { id: randomUUID(), question: 'Choose a source' };
  const full = {
    instructionIndex: 199,
    prompt: 'p'.repeat(500),
    detail: 'd'.repeat(500),
    options: Array.from({ length: 4 }, (_, i) => 'o'.repeat(119) + i),
  };
  const questions = Array.from({ length: 8 }, (_, i) =>
    i === 0 ? full : { instructionIndex: i - 1, prompt: 'Which item?', options: [] },
  );
  const { jobs, calls } = runner((path, options) => {
    if (path.endsWith('/reply')) {
      assert.deepEqual(options.body, { questionId: previous.id, answer: 'Confirmed' });
      return {};
    }
    return {
      id,
      state: 'awaiting_input',
      conversation: [previous, { ...question, questions, privateMetadata: 'ignored' }],
    };
  });
  const previous = { id: randomUUID(), question: 'Earlier?', answer: 'Confirmed', questions: null };
  const turn = await jobs.submit({ reply: id, questionId: previous.id, answer: 'Confirmed' });
  assert.deepEqual(turn.question, { ...question, questions });
  assert.deepEqual(calls, ['/health', '/jobs/' + id + '/reply', '/jobs/' + id]);
  assert.equal(jobs.status.stage, 'idle');
});
test('malformed structured guidance falls back to the original question as one unit', async () => {
  const question = { id: randomUUID(), question: 'Select the correct row.' };
  const item = { instructionIndex: 0, prompt: 'Which row?', options: ['Row 3'] };
  for (const questions of [
    undefined,
    null,
    [],
    Array(9).fill(item),
    {},
    ...[
      { instructionIndex: -1 },
      { instructionIndex: 200 },
      { instructionIndex: 0.1 },
      { instructionIndex: '0' },
      { prompt: ' ' },
      { prompt: 'x'.repeat(501) },
      { detail: null },
      { detail: 'd'.repeat(501) },
      { options: null },
      { options: [null] },
      { options: [''] },
      { options: ['x'.repeat(121)] },
      { options: Array(5).fill('X') },
      { unexpected: 'private' },
    ].map((change) => [item, { ...item, ...change }]),
  ]) {
    const { jobs } = runner((path) =>
      path.endsWith('/start')
        ? {}
        : { id, state: 'awaiting_input', conversation: [{ ...question, questions }] },
    );
    assert.deepEqual((await jobs.submit(turn)).question, question);
  }
});
test('a malformed fallback or invalid question identity never creates an answerable turn', async () => {
  const question = { id: randomUUID(), question: 'Clarify' };
  for (const conversation of [
    [],
    Array(21).fill(question),
    [{ ...question, id: 'invalid' }],
    [{ ...question, question: ' ' }],
    [{ ...question, question: 'a'.repeat(1501) }],
  ]) {
    const { jobs } = runner((path) =>
      path.endsWith('/start') ? {} : { id, state: 'awaiting_input', conversation },
    );
    await assert.rejects(jobs.submit(turn));
    assert.equal(jobs.status.stage, 'idle');
  }
});
test('stopping an in-flight reply cancels the existing job exactly once without sending another answer', async () => {
  const questionId = randomUUID();
  const { jobs, calls } = runner((path, _, app) => {
    if (path.endsWith('/reply')) {
      app.stop();
      throw Object.assign(new Error('interrupted'), { code: 'ECONNRESET' });
    }
    if (path.endsWith('/cancel')) return {};
    return { id, state: 'cancelled' };
  });
  await assert.rejects(jobs.submit({ reply: id, questionId, answer: 'Yes' }), /Run cancelled/);
  assert.deepEqual(calls, [
    '/health',
    '/jobs/' + id + '/reply',
    '/jobs/' + id + '/cancel',
    '/jobs/' + id,
  ]);
  assert.equal(jobs.status.stage, 'idle');
});
