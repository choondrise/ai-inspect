import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, writeFile, rm, truncate } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { commands } from '../src/desktop/contract.ts';
import { VisualSession } from '../electron/visualSession.ts';
import { Reports } from '../electron/report.ts';
import { digest } from '../electron/network.ts';

test('visual IPC accepts opaque native tokens only, with bounded instructions', () => {
  const id = randomUUID();
  const run = { kind: 'visualRun', message: 'Fill fields', files: [id] };
  const valid = (operation) => commands.safeParse({ action: 'workflow', operation }).success;
  for (const item of [
    { kind: 'visualPick' },
    run,
    { ...run, parent: id },
    { kind: 'visualApprove', id },
    { kind: 'visualDiscard', files: [] },
  ])
    assert.ok(valid(item));
  for (const item of [
    { kind: 'visualPick', path: '/tmp/example.docx' },
    { ...run, files: [] },
    { ...run, files: [id, id] },
    { ...run, files: ['/tmp/doc.xlsx'] },
    { ...run, files: Array.from({ length: 129 }, () => randomUUID()) },
    { ...run, message: ' ' },
    { ...run, message: 'a'.repeat(12001) },
    { ...run, parent: 'invalid' },
    { kind: 'visualApprove', id, approved: true },
    { kind: 'visualDiscard', files: ['input_01.docx'] },
  ])
    assert.equal(valid(item), false);
});

async function fixture(t) {
  const folder = await mkdtemp(join(tmpdir(), 'ai-visual-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const paths = [join(folder, 'sample.XLSX'), join(folder, 'report.docx')];
  await writeFile(paths[0], 'input1');
  await writeFile(paths[1], 'input2');
  const id = randomUUID();
  const output = Buffer.from('result');
  const job = {
    id,
    outputs: [{ name: 'output.docx', size: output.length, sha256: digest(output) }],
    resultHash: digest('result-manifest'),
  };
  const reports = new Reports({
    call: async (path, options) => {
      if (path === '/jobs/' + id + '/approve') {
        assert.equal(options.body.resultHash, job.resultHash);
        return {};
      }
      assert.equal(path, '/jobs/' + id + '/artifacts/output.docx');
      await options.receive(output);
    },
  });
  reports.submit = async () => job;
  const visual = new VisualSession(reports, async () => paths);
  const run = (files) => ({ kind: 'visualRun', files, message: 'Fill fields' });
  return { visual, reports, job, paths, run };
}

test('visual run uploads the selected snapshots, handles a bound clarification and gates saving', async (t) => {
  const { visual, job, paths, reports, run } = await fixture(t);
  const picked = (await visual.pick()).visualFiles;
  const files = picked.map((f) => f.id);
  assert.deepEqual(
    picked.map((f) => f.name),
    ['sample.XLSX', 'report.docx'],
  );
  assert.deepEqual(Object.keys(picked[0]).sort(), ['bytes', 'id', 'name']);
  await writeFile(paths[0], 'changed');
  const question = { id: randomUUID(), question: 'Which date?' };
  reports.submit = async (start) => {
    assert.deepEqual(
      start.inputs.map((x) => [x.name, x.file.bytes.toString()]),
      [
        ['input_01.xlsx', 'input1'],
        ['input_02.docx', 'input2'],
      ],
    );
    assert.deepEqual(JSON.parse(start.script), {
      kind: 'document-prompt-v1',
      prompt: 'Fill fields',
    });
    return { id: job.id, question };
  };
  const answer = await visual.run(run(files));
  assert.equal(answer.execution.question, question.id);
  assert.throws(() => visual.approve(job.id));
  const reply = { ...run(files), parent: job.id, message: '27 Nov' };
  await assert.rejects(visual.run({ ...reply, files: files.toReversed() }), /again/);
  reports.submit = async (start) => {
    assert.deepEqual(start, { reply: job.id, questionId: question.id, answer: '27 Nov' });
    return job;
  };
  const preview = await visual.run(reply);
  assert.equal(Buffer.from(preview.visualFiles[0].bytes).toString(), 'result');
  assert.deepEqual(preview.execution.outputs, ['output.docx']);
  assert.throws(() => visual.approvedResult(job.id), /Approve/);
  assert.throws(() => visual.approve(randomUUID()));
  visual.approve(job.id);
  assert.equal(visual.approvedResult(job.id), job);
  visual.discard([files[0]]);
  assert.equal(visual.approvedResult(job.id), undefined);
  await assert.rejects(visual.run(run(files)), /again/);
});

test('refuse unsupported, oversized, tampered, and stale visual documents', async (t) => {
  const { visual, job, paths, reports, run } = await fixture(t);
  const files = (await visual.pick()).visualFiles.map((f) => f.id);
  const item = job.outputs[0];
  for (const change of [
    { size: 25 * 1024 * 1024 },
    { name: 'result.txt' },
    { sha256: digest('changed') },
    { size: 5 },
  ]) {
    reports.submit = async () => ({ ...job, outputs: [{ ...item, ...change }] });
    await assert.rejects(visual.run(run(files)), /Visual results|verification failed/);
    assert.throws(() => visual.approve(job.id));
  }
  reports.submit = async () => {
    visual.discard(files);
    return job;
  };
  await assert.rejects(visual.run(run(files)), /session changed/);
  assert.throws(() => visual.approve(job.id));
  await truncate(paths[0], 25 * 1024 * 1024);
  await assert.rejects(visual.pick(), /24 MiB/);
  paths[0] = paths[0] + '.pdf';
  await writeFile(paths[0], 'unsupported');
  await assert.rejects(visual.pick(), /docx/);
  paths.length = 0;
  assert.deepEqual(await visual.pick(), { visualFiles: [] });
});
test('keep legacy and macro-enabled Excel names and output bytes through approval', async (t) => {
  const { visual, job, paths, run } = await fixture(t);
  paths[0] += '.xls';
  paths[1] += '.xlsm';
  for (const path of paths) await writeFile(path, 'synthetic');
  const picked = (await visual.pick()).visualFiles;
  const ids = picked.map((f) => f.id);
  for (const ext of ['xls', 'xlsm']) {
    job.outputs[0].name = 'output.' + ext;
    const session = new VisualSession(
      {
        submit: async ({ inputs }) => {
          assert.deepEqual(
            inputs.map((i) => i.name),
            ['input_01.xls', 'input_02.xlsm'],
          );
          return job;
        },
        operation: async (_, action) => action(new AbortController().signal),
        receive: async (_, index, signal, chunk) => chunk(Buffer.from('result')),
      },
      async () => paths,
    );
    const files = (await session.pick()).visualFiles;
    const reply = await session.run(run(files.map((f) => f.id)));
    assert.equal(reply.visualFiles[0].name, 'output.' + ext);
    assert.equal(Buffer.from(reply.visualFiles[0].bytes).toString(), 'result');
    session.approve(job.id);
    assert.equal(session.approvedResult(job.id), job);
  }
  visual.discard(ids);
});
