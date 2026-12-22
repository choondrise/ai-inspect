import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { commands } from '../src/desktop/contract.ts';
import { outputNames, Transfers, saveVisualFiles } from '../electron/transfers.ts';
import { Reports } from '../electron/report.ts';
import { digest } from '../electron/network.ts';

const payloads = [Buffer.from('abc'), Buffer.from('123456789')];
const job = {
  id: randomUUID(),
  resultHash: digest('synthetic'),
  outputs: payloads.map((b, i) => ({
    name: 'result_' + i + '.xlsx',
    size: b.length,
    sha256: digest(b),
  })),
};
const names = ['Završni pregled.xlsx', 'Report 2.xlsx'];
const items = job.outputs.map((out, i) => ({ i, name: names[i], size: out.size }));

test('visual aliases stay local, unique and extension-preserving', () => {
  const valid = (options) =>
    commands.safeParse({
      action: 'workflow',
      operation: { kind: 'download', id: job.id, ...options },
    }).success;
  assert.ok(valid({ names, index: 0 }));
  assert.deepEqual(outputNames(job.outputs, names), names);
  for (const name of [
    '../test.xlsx',
    'a/b.xlsx',
    'C:\\bad.xlsx',
    'foo:bar.xlsx',
    'CON.xlsx',
    'File.xlsx.',
    'x\n.xlsx',
    'a'.repeat(135) + '.xlsx',
  ])
    assert.equal(valid({ names: [name] }), false);
  for (const bad of [
    [names[0]],
    ['a.docx', 'b.xlsx'],
    ['a.xlsx', 'A.xlsx'],
    ['é.xlsx', 'e\u0301.xlsx'],
  ])
    assert.throws(() => outputNames(job.outputs, bad));
  assert.equal(valid({ names, from: 64 }), false);
  assert.equal(valid({ names, index: -1 }), false);
});
test('progress is weighted by bytes and separates conversion from completion', () => {
  const jobs = { status: { stage: 'uploading' } };
  const tracker = new Transfers(jobs, false, items);
  tracker.update(0, 'preparing');
  assert.equal(jobs.status.percent, 25);
  assert.equal(jobs.status.transfer.files[0].phase, 'preparing');
  tracker.update(0, 'done');
  tracker.update(1, 'sending', 3);
  assert.equal(jobs.status.percent, 50);
  jobs.status = { stage: 'stopping' };
  tracker.update(1, 'sending', 7);
  assert.equal(jobs.status.stage, 'stopping');
});
test('stop keeps verified files, removes partial files and allows saving only the remainder', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'visual-save-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  let stop = true;
  const seen = [];
  const jobs = new Reports({
    call: async (path, op) => {
      if (path.endsWith('/approve')) {
        assert.equal(op.body.resultHash, job.resultHash);
        return {};
      }
      const i = job.outputs.findIndex((f) => path.endsWith('/artifacts/' + f.name));
      seen.push(i);
      await op.receive(payloads[i].subarray(0, 3));
      if (i === 1 && stop) {
        assert.equal(jobs.status.percent, 50);
        jobs.stop();
        return;
      }
      if (i === 1) await op.receive(payloads[i].subarray(3));
    },
  });
  const reply = await saveVisualFiles(jobs, job, items, dir);
  assert.equal(reply.resumeAt, 1);
  assert.equal(reply.transfer.state, 'stopped');
  assert.deepEqual(await readdir(dir), [names[0]]);
  assert.deepEqual(await readFile(join(dir, names[0])), payloads[0]);
  stop = false;
  const path = join(dir, names[1]);
  const saved = await saveVisualFiles(jobs, job, items.slice(reply.resumeAt), path);
  assert.equal(saved.saved, true);
  assert.deepEqual(seen, [0, 1, 1]);
  await assert.rejects(saveVisualFiles(jobs, job, items.slice(1), path), { code: 'EEXIST' });
  assert.deepEqual(await readFile(path), payloads[1]);
  assert.equal((await readdir(dir)).length, 2);
});
