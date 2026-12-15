import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { commands } from '../src/desktop/contract.ts';
import {
  caseSchema,
  joinCases,
  trialCases,
  blankCase,
} from '../src/features/workflows/trialCases.ts';
import { restoreCases } from '../src/desktop/trialRetry.ts';
import { runCases } from '../electron/trialCases.ts';
import { Reports } from '../electron/report.ts';
import { digest } from '../electron/network.ts';

const id = randomUUID();
const card = {
  id,
  inputs: [{ name: 'a.txt' }],
  outputs: ['b.txt'],
  definitionHash: digest('example'),
};
const op = { kind: 'trial', id, files: [randomUUID()], references: [null] };
const next = { files: [randomUUID()], references: [randomUUID()] };
const group = { ...op, additionalCases: [next] };

test('trial IPC accepts one to ten cases, with no executable or review information', () => {
  const valid = (operation) => commands.safeParse({ action: 'workflow', operation }).success;
  assert.ok(valid(op));
  assert.ok(valid({ ...op, additionalCases: Array(9).fill(next) }));
  for (const additionalCases of [
    [],
    Array(10).fill(next),
    [{ ...next, script: 'x' }],
    [{ ...next, files: [] }],
    [{ ...next, files: ['/root/private'] }],
    [{ ...next, references: [null, 'bad'] }],
    [{ ...next, reviewHash: digest('x') }],
  ])
    assert.ok(!valid({ ...op, additionalCases }));
});

test('each test case uses its own files and references. Retry clears assistant approvals', () => {
  const first = {
    ...blankCase(),
    testFiles: [{ id: 1, name: '1.txt' }],
    references: [{ name: 'b.txt', output: 'b.txt' }],
  };
  const file = { id: 3, name: 'reference.txt' };
  const second = {
    testFiles: [{ id: 2, name: '2.txt' }],
    references: [{ name: file.name, output: 'b.txt', fileId: file.id }],
    referenceFiles: [file],
  };
  const schema = caseSchema(card.outputs, card.inputs);
  const configs = [first, second];
  assert.deepEqual(trialCases(joinCases(configs)), configs);
  assert.throws(() => joinCases([]));
  assert.throws(() => joinCases(Array(11).fill(first)));
  for (const entry of configs) assert.ok(schema.safeParse(entry).success);
  for (const entry of [
    blankCase(),
    { ...second, testFiles: [file, file] },
    { ...first, testFiles: [{ id: 1, name: 'other.xlsx' }] },
    { ...second, references: [] },
  ])
    assert.ok(!schema.safeParse(entry).success);
  const retry = { card, configs, rules: [] };
  const restored = trialCases(restoreCases(retry, card, true));
  assert.deepEqual(restored, [{ ...first, references: [] }, second]);
  assert.equal(restoreCases(retry, { ...card, outputs: ['other.txt'] }, true), undefined);
  assert.equal(restoreCases(retry, { ...card, inputs: [{ name: 'other.txt' }] }, true), undefined);
  assert.equal(restoreCases(retry, card, false), undefined);
});

function fixture({ repeat = false, mismatch = false, legacy = false, stop = false } = {}) {
  const scripts = [];
  const jobIds = [];
  const docs = {
    inputs: (files) => [input('a.txt', repeat ? 'same' : files[0])],
    references: async (files) => [input('ref.txt', files[0] ?? 'example')],
  };
  function input(name, content) {
    const bytes = Buffer.from(content);
    return { name, file: { name, size: bytes.length, bytes } };
  }
  const outputs = [{ name: 'b.txt', sha256: digest('demo'), size: 4 }];
  const jobs = new Reports({
    async call(path, { body } = {}) {
      const job = jobIds.at(-1);
      if (path === '/health') return { status: 'ok', activeJob: null };
      if (path === '/capabilities')
        return {
          trialCasesVersion: legacy ? 0 : 1,
          inspectionReportVersion: 1,
          inspectionWorkflows: [],
          uploadVersion: 2,
          availableInputBytes: 1000,
          chunkBytes: 1024,
        };
      if (path === '/v2/uploads') {
        const jobId = randomUUID();
        jobIds.push(jobId);
        scripts.push(JSON.parse(body.script));
        return { id: jobId, state: 'receiving', scriptHash: digest(body.script) };
      }
      if (path === '/v2/uploads/cancel') return {};
      if (path.includes('/files/')) return { offset: body.length };
      if (path.endsWith('/complete')) return { id: job, state: 'uploaded' };
      if (path.endsWith('/start')) return {};
      if (path === '/jobs/' + job)
        return { id: job, state: 'ready', outputs, resultHash: digest(JSON.stringify(outputs)) };
      if (path.endsWith('/review-workflow')) {
        if (stop) jobs.stop();
        return {
          reviewHash: digest(job),
          pairs: [
            {
              output: 'b.txt',
              reference: mismatch ? 'c.txt' : 'ref.txt',
              match: scripts.length === 1,
            },
          ],
        };
      }
      throw Error('Unexpected request ' + path);
    },
  });
  return {
    jobs,
    jobIds,
    scripts,
    run: (request = group, repair = false) => runCases(request, card, {}, repair, docs, jobs),
  };
}

test('the client runs all cases in order, binds all reviews and preserves a mismatch', async () => {
  const { run, jobIds, scripts, jobs } = fixture();
  const result = await run();
  assert.equal(jobs.trialCase, undefined);
  assert.deepEqual(result.status.trialCase, { index: 1, count: 2 });
  assert.equal(scripts.length, 2);
  assert.ok(scripts[0].suite.id);
  assert.deepEqual(
    scripts.map((s) => s.suite),
    [0, 1].map((index) => ({ id: scripts[0].suite.id, count: 2, index })),
  );
  assert.deepEqual(
    result.completed.map((c) => c.checked.pairs[0].match),
    [true, false],
  );
  assert.deepEqual(result.approval, {
    candidate: id,
    reviewHash: digest(jobIds[0]),
    additionalTrials: [{ trialId: jobIds[1], reviewHash: digest(jobIds[1]) }],
  });
});

test('a failed or cancelled case stops further work without producing publication evidence', async () => {
  for (const [options, error, index] of [
    [{ repeat: true }, /different input/, 1],
    [{ mismatch: true }, /Trial files changed/, 0],
    [{ legacy: true }, /Multiple test cases unavailable/, 0],
    [{ stop: true }, /finished before it could be stopped/, 0],
  ]) {
    const { jobs, scripts, run } = fixture(options);
    await assert.rejects(run(), error);
    assert.ok(scripts.length <= 1);
    assert.equal(jobs.trialCase, undefined);
    assert.equal(jobs.failedCase, index);
  }
  await assert.rejects(fixture().run(group, true), /Multiple test cases unavailable/);
  const single = fixture({ legacy: true });
  assert.equal((await single.run(op)).approval.additionalTrials.length, 0);
  assert.equal(single.scripts[0].suite, undefined);
});
