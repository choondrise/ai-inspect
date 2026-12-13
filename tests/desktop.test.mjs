import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, readFile, readdir, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { commands } from '../src/desktop/contract.ts';
import { Choices, inspectFile, readSelected, saveVerified } from '../electron/files.ts';
import { credentials, digest, limits } from '../electron/network.ts';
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
