import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, readFile, readdir, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { commands } from '../src/desktop/contract.ts';
import { Choices, inspectFile, readSelected, saveVerified } from '../electron/files.ts';
import { credentials, digest, limits, readCatalog } from '../electron/network.ts';
import { Reports } from '../electron/report.ts';
async function temp(t) {
  const dir = await mkdtemp(join(tmpdir(), 'inspect-tests-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
test('IPC accepts calendar dates and handles only', () => {
  const run = {
    action: 'run',
    project: 'PIREKO',
    date: '2024-02-29',
    workbook: randomUUID(),
    previous: randomUUID(),
  };
  assert.ok(commands.safeParse(run).success);
  for (const change of [
    { date: '2025-02-29' },
    { project: 'other' },
    { workbook: '/tmp/file.xlsx' },
    { path: 'other' },
  ])
    assert.equal(commands.safeParse({ ...run, ...change }).success, false);
  assert.equal(credentials.safeParse({ endpoint: 'http://localhost' }).success, false);
});
test('folder resolution excludes locks, rejects ties and detects changes', async (t) => {
  const dir = await temp(t);
  for (const name of ['old.xlsx', '~$lock.xlsx', 'Č.xlsx', 'other.docx'])
    await writeFile(join(dir, name), name);
  const old = join(dir, 'old.xlsx'),
    latest = join(dir, 'Č.xlsx');
  await utimes(old, 10, 10);
  await utimes(latest, 20, 20);
  const choices = new Choices();
  const files = await choices.latest(dir);
  assert.equal(files.workbook.name, 'Č.xlsx');
  assert.equal(files.previous.name, 'other.docx');
  const file = choices.get('workbook', files.workbook.id);
  assert.throws(() => choices.get('previous', files.workbook.id));
  await writeFile(latest, 'changed');
  await assert.rejects(readSelected(file, new AbortController().signal, 4), /changed/);
  await utimes(latest, 10, 10);
  await assert.rejects(choices.latest(dir), /modification/);
});
test('verified save refuses corruption and collisions and removes partial downloads', async (t) => {
  const dir = await temp(t);
  const path = join(dir, 'out.docx');
  const data = Buffer.from('fixture'),
    manifest = { size: data.length, sha256: digest(data) };
  await assert.rejects(
    saveVerified(path, manifest, (write) => write(Buffer.from('garbage'))),
    /verification/,
  );
  assert.deepEqual(await readdir(dir), []);
  await saveVerified(path, manifest, (write) => write(data));
  await assert.rejects(
    saveVerified(path, manifest, (write) => write(data)),
    { code: 'EEXIST' },
  );
  assert.deepEqual(await readFile(path), data);
  assert.deepEqual(await readdir(dir), ['out.docx']);
});
const caps = {
  uploadVersion: 2,
  inspectionReportVersion: 1,
  inspectionWorkflows: [{ name: 'Report', description: 'Test', project: 'WE_KR' }],
  availableInputBytes: 1000,
  chunkBytes: 4,
};
test('catalog rejects unsupported and ambiguous contracts', () => {
  for (const patch of [
    { uploadVersion: 1 },
    { chunkBytes: 0 },
    { availableReportInputBytes: -1 },
    { maxInputBytes: 0 },
    { inspectionWorkflows: Array(2).fill(caps.inspectionWorkflows[0]) },
  ]) {
    assert.equal(limits.safeParse({ ...caps, ...patch }).success, false);
  }
});
async function files(t) {
  const dir = await temp(t);
  const make = async (name, role) => {
    const path = join(dir, name);
    await writeFile(path, 'test document');
    return inspectFile(path, role);
  };
  return Promise.all([make('progress.xlsx', 'workbook'), make('prior.docx', 'previous')]);
}
test('a lost start response reconciles by job id without launching twice', async (t) => {
  const inputs = await files(t);
  const id = randomUUID();
  let starts = 0;
  let chunks = 0;
  const outputs = [{ name: 'result.docx', sha256: digest('demo'), size: 4 }];
  const reports = new Reports({
    call: async (path, { body } = {}) => {
      if (path === '/health') return { status: 'ok', activeJob: null };
      if (path === '/capabilities') return caps;
      if (path === '/v2/uploads')
        return { id, state: 'receiving', scriptHash: digest(body.script) };
      if (path.includes('/files/')) {
        chunks++;
        return { offset: Number(path.split('=')[1]) + body.length };
      }
      if (path.endsWith('/complete')) return { id, state: 'uploaded' };
      if (path.endsWith('/start')) {
        starts++;
        throw new Error('dropped response');
      }
      assert.equal(path, '/jobs/' + id);
      return { id, state: 'ready', resultHash: digest(JSON.stringify(outputs)), outputs };
    },
  });
  const first = reports.run('WE_KR', '2026-11-27', inputs);
  await assert.rejects(reports.run('WE_KR', '2026-11-27', inputs), /already active/);
  assert.equal(await first, 'result.docx');
  assert.equal(starts, 1);
  assert.equal(chunks, 8);
});
test('busy server never receives input bytes', async (t) => {
  const reports = new Reports({
    call: async (path) => {
      assert.equal(path, '/health');
      return { status: 'ok', activeJob: randomUUID() };
    },
  });
  await assert.rejects(reports.run('WE_KR', '2026-11-27', await files(t)), /Another workflow/);
  assert.equal(reports.status.stage, 'idle');
});
test('stopping an upload cancels the reservation without starting a report', async (t) => {
  const inputs = await files(t);
  const id = randomUUID();
  const paths = [];
  const reports = new Reports({
    call: async (path, { body } = {}) => {
      paths.push(path);
      if (path === '/health') return { status: 'ok', activeJob: null };
      if (path === '/capabilities') return caps;
      if (path === '/v2/uploads')
        return { id, state: 'receiving', scriptHash: digest(body.script) };
      if (path.includes('/files/')) {
        reports.stop();
        throw new Error('aborted');
      }
      return { state: 'cancelled' };
    },
  });
  await assert.rejects(reports.run('WE_KR', '2026-11-27', inputs), /Upload stopped/);
  assert.equal(paths.at(-1), '/v2/uploads/cancel');
  assert.equal(
    paths.some((p) => p.endsWith('/start')),
    false,
  );
  assert.equal(reports.status.stage, 'idle');
});

test('custom folders suggest by type in role order and reject ambiguous assignments', async (t) => {
  const { suggestFiles } = await import('../electron/files.ts');
  const dir = await temp(t);
  for (const name of ['old.txt', 'new.txt', 'report.pdf', '~$draft.txt']) {
    const path = join(dir, name);
    await writeFile(path, name);
    await utimes(path, 10, name === 'old.txt' ? 5 : 10);
  }
  const slots = [{ name: 'a.pdf' }, { name: 'b.txt' }];
  assert.deepEqual(
    (await suggestFiles(dir, slots)).map((f) => f.name),
    ['report.pdf', 'new.txt'],
  );
  await assert.rejects(suggestFiles(dir, [...slots, slots[0]]), /same file type/);
  await assert.rejects(suggestFiles(dir, [{ name: 'a.png' }]), /No matching/);
  await utimes(join(dir, 'old.txt'), 10, 10);
  await assert.rejects(suggestFiles(dir, slots), /share the newest/);
});

function catalogFixture(state = {}, versions = {}, workflows = []) {
  const calls = [];
  const load = () =>
    readCatalog({
      async call(path) {
        calls.push(path);
        if (path === '/health') return { status: 'ok', activeJob: null, ...state };
        if (path === '/capabilities') return { ...caps, ...versions };
        assert.equal(path, '/workflows?view=desktop');
        return workflows;
      },
    });
  return { calls, load };
}

test('connection information includes a safe revision and no arbitrary server data', async () => {
  const fixture = catalogFixture({ revision: 'ab'.repeat(20), token: 'private' });
  assert.deepEqual(await fixture.load(), {
    connection: 'online',
    revision: 'ab'.repeat(6),
    catalog: caps.inspectionWorkflows,
    busy: false,
    accountSupported: false,
    repairSupported: false,
    trialCasesSupported: false,
    comparisonSupported: false,
    metadataSupported: false,
    deletionSupported: false,
    authoring: false,
    custom: [],
  });
  assert.deepEqual(fixture.calls, ['/health', '/capabilities']);
  for (const revision of [undefined, 'development', 'bad response', 'ab'.repeat(32)]) {
    const reply = await catalogFixture({ revision }).load();
    assert.equal(reply.revision, undefined);
  }
  for (const endpoint of [
    'https://name:password@host',
    'https://host/path',
    'https://host?secret=1',
    'https://host#tag',
  ]) {
    assert.equal(credentials.shape.endpoint.safeParse(endpoint).success, false);
  }
});

test('server states and incompatible contracts stop before unsupported requests', async () => {
  for (const state of [{ signingIn: true }, { activeJob: randomUUID() }]) {
    const reply = await catalogFixture(state).load();
    assert.equal(reply.connection, 'busy');
    assert.equal(reply.busy, true);
  }
  for (const [state, expected] of [
    [{ maintenance: true }, 'maintenance'],
    [{ maintenance: 'yes' }, 'incompatible'],
    [{ status: 'anything' }, 'incompatible'],
  ]) {
    const fixture = catalogFixture(state);
    await assert.rejects(fixture.load(), { connection: expected });
    assert.deepEqual(fixture.calls, ['/health']);
  }
  const fixture = catalogFixture(
    { revision: '0123456' },
    { uploadVersion: 1, savedWorkflowVersion: 1 },
  );
  await assert.rejects(fixture.load(), { connection: 'incompatible', revision: '0123456' });
  assert.deepEqual(fixture.calls, ['/health', '/capabilities']);
  await assert.rejects(catalogFixture({}, { savedWorkflowVersion: 1 }, [{}]).load(), {
    connection: 'incompatible',
  });
});

test('catalog negotiates supported features independently and respects saved-only installations', async () => {
  const features = {
    accountVersion: 1,
    trialVersion: 1,
    trialCasesVersion: 1,
    aiWorkflowVersion: 1,
    savedWorkflowVersion: 1,
    repairVersion: 1,
    workflowMetadataVersion: 1,
  };
  const supported = catalogFixture({}, features);
  const reply = await supported.load();
  assert.ok(
    reply.authoring &&
      reply.trialCasesSupported &&
      reply.accountSupported &&
      reply.repairSupported &&
      reply.metadataSupported,
  );
  assert.deepEqual(supported.calls, ['/health', '/capabilities', '/workflows?view=desktop']);
  for (const key of ['trialVersion', 'aiWorkflowVersion', 'savedWorkflowVersion']) {
    const fixture = catalogFixture({}, { ...features, [key]: 2 });
    const old = await fixture.load();
    assert.equal(old.authoring, false);
    assert.equal(old.trialCasesSupported, false);
    assert.equal(old.repairSupported, false);
    assert.equal(old.accountSupported, true);
    assert.equal(fixture.calls.includes('/workflows?view=desktop'), key !== 'savedWorkflowVersion');
  }
  const partial = await catalogFixture(
    {},
    { ...features, accountVersion: 0, repairVersion: 2, workflowMetadataVersion: 2 },
  ).load();
  assert.ok(partial.authoring);
  assert.equal(partial.accountSupported, false);
  assert.equal(partial.repairSupported, false);
  assert.equal(partial.metadataSupported, false);
});

test('maintenance during a report stops before checking or reserving any upload', async (t) => {
  const calls = [];
  const reports = new Reports({
    call: async (path) => {
      calls.push(path);
      return { status: 'ok', activeJob: null, maintenance: true };
    },
  });
  await assert.rejects(reports.run('WE_KR', '2026-11-27', await files(t)), {
    connection: 'maintenance',
  });
  assert.deepEqual(calls, ['/health']);
  assert.equal(reports.status.stage, 'idle');
});

test('capacity pressure allows a single reservation for cleanup, never an unreserved upload', async (t) => {
  const inputs = await files(t);
  for (const [extra, expected, reservations] of [
    [{ availableInputBytes: 0 }, /Insufficient server capacity/, 0],
    [{ availableReportInputBytes: 0 }, /Insufficient server capacity/, 0],
    [{ availableReportInputBytes: 0, maxInputBytes: 1 }, /exceed the server limit/, 0],
    [
      { availableInputBytes: 0, availableReportInputBytes: 0, maxInputBytes: 100 },
      /working space/,
      1,
    ],
  ]) {
    const seen = [];
    const reports = new Reports({
      call: async (path) => {
        seen.push(path);
        if (path === '/health') return { status: 'ok', activeJob: null };
        if (path === '/capabilities') return { ...caps, ...extra };
        if (path === '/v2/uploads/cancel') return {};
        if (path === '/v2/uploads') throw new Error('The server is out of working space.');
        throw new Error('Unexpected request');
      },
    });
    await assert.rejects(reports.run('WE_KR', '2026-11-27', inputs), expected);
    assert.equal(seen.filter((path) => path === '/v2/uploads').length, reservations);
    assert.equal(
      seen.some((path) => path.includes('/files/') || path.endsWith('/start')),
      false,
    );
  }
});

test('comparison controls require an authoring server with the supported comparison version', async () => {
  const caps = {
    trialVersion: 1,
    savedWorkflowVersion: 1,
    aiWorkflowVersion: 1,
    comparisonVersion: 1,
  };
  assert.equal((await catalogFixture({}, caps).load()).comparisonSupported, true);
  for (const patch of [
    { comparisonVersion: undefined },
    { comparisonVersion: 2 },
    { trialVersion: 0 },
  ])
    assert.equal(
      (await catalogFixture({}, { ...caps, ...patch }).load()).comparisonSupported,
      false,
    );
});

test('only the supported deletion protocol enables workflow removal', async () => {
  for (const workflowDeletionVersion of [0, 1, 2]) {
    const reply = await catalogFixture({}, { workflowDeletionVersion }).load();
    assert.equal(reply.deletionSupported, workflowDeletionVersion === 1);
  }
});

test('folder slots migrate independently and remain isolated by project and definition', async (t) => {
  const { inputPaths, withInputs, validateFolders, destination } =
    await import('../electron/folders.ts');
  const dir = await temp(t);
  const base = { folders: { PIREKO: dir }, customFolders: {} };
  const key = { project: 'PIREKO' };
  assert.deepEqual(inputPaths(base, key, 2), [dir, dir]);
  const changed = withInputs(base, key, ['A', 'B']);
  assert.deepEqual(inputPaths(changed, key, 2), ['A', 'B']);
  assert.deepEqual(inputPaths(changed, { project: 'WE_KR' }, 2), ['', '']);
  const custom = { id: randomUUID(), definitionHash: 'f'.repeat(64) };
  const next = withInputs(changed, custom, ['first', 'second']);
  assert.deepEqual(inputPaths(next, custom, 2), ['first', 'second']);
  assert.deepEqual(inputPaths(next, { ...custom, definitionHash: 'a'.repeat(64) }, 2), ['', '']);
  assert.throws(() => validateFolders(['A', 'A'], ['.txt', '.txt']), /different folders/);
  assert.throws(() => validateFolders(['A'], ['.txt'], 2), /each role/);
  validateFolders(['A', 'B'], ['.txt', '.txt']);
  assert.equal(await destination(dir, 'fallback'), dir);
  assert.equal(await destination(join(dir, 'gone'), 'fallback'), 'fallback');
  for (const slot of [-1, 2, 0.5, 'path'])
    assert.equal(
      commands.safeParse({ action: 'folder', project: 'PIREKO', slot, choose: true }).success,
      false,
    );
});

test('one input scan ignores other extensions and leaves the other role intact on failure', async (t) => {
  const dir = await temp(t),
    other = await temp(t);
  const choices = new Choices();
  await writeFile(join(dir, 'old.docx'), 'document');
  await writeFile(join(other, 'new.xlsx'), 'table');
  await writeFile(join(other, 'ignored.docx'), '');
  const previous = await choices.latest(dir, 'previous');
  const workbook = await choices.latest(other, 'workbook');
  assert.equal(workbook.workbook.name, 'new.xlsx');
  assert.equal(workbook.previous, undefined);
  await assert.rejects(choices.latest(dir, 'workbook'), /No matching/);
  assert.throws(() => choices.get('workbook', workbook.workbook.id));
  assert.equal(choices.get('previous', previous.previous.id).name, 'old.docx');
});
