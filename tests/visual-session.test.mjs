import test from 'node:test';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, writeFile, rm, truncate } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { commands } from '../src/desktop/contract.ts';
import { VisualSession } from '../electron/visualSession.ts';
import { Reports } from '../electron/report.ts';
import { VisualCache, cleanAbandonedPreviews } from '../electron/visualCache.ts';
import { readFile, readdir, stat } from 'node:fs/promises';
import { digest, PreviewProblem } from '../electron/network.ts';

test('visual IPC accepts opaque native tokens only, with bounded instructions', () => {
  const id = randomUUID();
  const run = { kind: 'visualRun', message: 'Fill fields', files: [id] };
  const valid = (operation) => commands.safeParse({ action: 'workflow', operation }).success;
  for (const item of [
    { kind: 'visualPick' },
    { kind: 'visualPreview', id },
    run,
    { ...run, parent: id, questionId: randomUUID(), message: 'a'.repeat(12000) },
    { kind: 'visualApprove', id },
    { kind: 'visualDiscard', files: [] },
  ])
    assert.ok(valid(item));
  for (const item of [
    { kind: 'visualPick', path: '/tmp/example.docx' },
    { kind: 'visualPreview', id: '/tmp/file' },
    { kind: 'visualPreview', id, path: 'file' },
    { ...run, files: [] },
    { ...run, files: [id, id] },
    { ...run, files: ['/tmp/doc.xlsx'] },
    { ...run, files: Array.from({ length: 129 }, () => randomUUID()) },
    { ...run, message: ' ' },
    { ...run, message: 'a'.repeat(12001) },
    { ...run, parent: 'invalid' },
    { ...run, parent: id },
    { ...run, questionId: id },
    { ...run, parent: id, questionId: 'invalid' },
    { ...run, parent: id, questionId: id, message: 'abc\0' },
    { ...run, parent: id, questionId: id, message: 'a'.repeat(12001) },
    { kind: 'visualApprove', id, approved: true },
    { kind: 'visualDiscard', files: ['input_01.docx'] },
  ])
    assert.equal(valid(item), false);
});

async function fixture(t, pressured = () => false) {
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
  const conversions = [];
  const reports = new Reports({
    call: async (path, options) => {
      if (path.startsWith('/v1/visual-preview/')) {
        assert.equal(options.method, 'POST');
        assert.equal(options.max, 32 * 1024 * 1024);
        assert.ok(Buffer.isBuffer(options.body));
        assert.equal(options.signal.aborted, false);
        conversions.push([path, options.body.toString()]);
        return {
          format: path.endsWith('/docx') ? 'sfdt' : 'spreadsheet',
          data: '{"converted":true}',
        };
      }
      if (path === '/jobs/' + id + '/approve') {
        assert.equal(options.body.resultHash, job.resultHash);
        return {};
      }
      assert.equal(path, '/jobs/' + id + '/artifacts/output.docx');
      await options.receive(output);
    },
  });
  reports.submit = async () => job;
  const cache = new VisualCache(folder, pressured);
  const visual = new VisualSession(reports, async () => paths, cache);
  t.after(() => visual.clear());
  const run = (files) => ({ kind: 'visualRun', files, message: 'Fill fields' });
  return { visual, reports, job, paths, run, conversions, folder, cache };
}

test('visual run uploads the selected snapshots, handles a bound clarification and gates saving', async (t) => {
  const { visual, job, paths, reports, run, conversions } = await fixture(t);
  const picked = (await visual.pick()).visualFiles;
  const files = picked.map((f) => f.id);
  assert.deepEqual(
    picked.map((f) => f.name),
    ['sample.XLSX', 'report.docx'],
  );
  assert.deepEqual(Object.keys(picked[0]).sort(), ['bytes', 'format', 'id', 'name']);
  await writeFile(paths[0], 'changed');
  const question = {
    id: randomUUID(),
    question: 'Which date?',
    questions: [{ instructionIndex: 0, prompt: 'Which date?', options: ['27 Nov', '28 Nov'] }],
  };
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
  assert.deepEqual(answer.execution.questions, question.questions);
  assert.equal(answer.execution.summary, question.question);
  assert.throws(() => visual.approve(job.id));
  const reply = { ...run(files), parent: job.id, questionId: question.id, message: '27 Nov' };
  await assert.rejects(visual.run({ ...reply, files: files.toReversed() }), /again/);
  reports.submit = async (start) => {
    assert.deepEqual(start, { reply: job.id, questionId: question.id, answer: '27 Nov' });
    return job;
  };
  const preview = await visual.run(reply);
  assert.deepEqual(Object.keys(preview.visualFiles[0]).sort(), ['bytes', 'format', 'id', 'name']);
  assert.throws(() => visual.approve(job.id), /Review/);
  assert.deepEqual((await visual.preview(preview.visualFiles[0].id)).preview, {
    format: 'sfdt',
    data: '{"converted":true}',
  });
  assert.deepEqual(conversions, [
    ['/v1/visual-preview/xlsx', 'input1'],
    ['/v1/visual-preview/docx', 'input2'],
    ['/v1/visual-preview/docx', 'result'],
  ]);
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
  assert.deepEqual((await visual.pick()).visualFailures, [{ name: 'sample.XLSX', reason: 'size' }]);
  paths[0] = paths[0] + '.pdf';
  await writeFile(paths[0], 'unsupported');
  assert.deepEqual((await visual.pick()).visualFailures, [
    { name: 'sample.XLSX.pdf', reason: 'invalid' },
  ]);
  paths.length = 0;
  assert.deepEqual(await visual.pick(), { visualFiles: [] });
});
test('keep legacy and macro-enabled Excel names and convert only verified output bytes', async (t) => {
  const { visual, job, paths, run, reports, conversions, folder } = await fixture(t);
  paths[0] += '.xls';
  paths[1] += '.xlsm';
  for (const path of paths) await writeFile(path, 'synthetic');
  const picked = (await visual.pick()).visualFiles;
  const ids = picked.map((f) => f.id);
  for (const ext of ['xls', 'xlsm']) {
    job.outputs[0].name = 'output.' + ext;
    const session = new VisualSession(
      {
        api: reports.api,
        status: { stage: 'idle' },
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
      new VisualCache(folder, () => false),
    );
    const files = (await session.pick()).visualFiles;
    const reply = await session.run(run(files.map((f) => f.id)));
    assert.equal(reply.visualFiles[0].name, 'output.' + ext);
    assert.equal((await session.preview(reply.visualFiles[0].id)).preview.format, 'spreadsheet');
    assert.deepEqual(conversions.slice(-3), [
      ['/v1/visual-preview/xls', 'synthetic'],
      ['/v1/visual-preview/xlsm', 'synthetic'],
      ['/v1/visual-preview/' + ext, 'result'],
    ]);
    session.approve(job.id);
    assert.equal(session.approvedResult(job.id), job);
  }
  visual.discard(ids);
});

test('fail closed when preview conversion is unavailable or malformed', async (t) => {
  const { visual, reports, job, run, conversions } = await fixture(t);
  const files = (await visual.pick()).visualFiles.map((f) => f.id);
  const original = reports.api.call;
  for (const payload of [
    null,
    { format: 'sfdt', data: 'wrong type' },
    { format: 'spreadsheet', data: '    ' },
    { format: 'spreadsheet', data: '{}', bytes: 'unexpected' },
  ]) {
    reports.api.call = async () => payload;
    const response = await visual.pick();
    assert.equal(response.visualFailures[0].reason, 'invalid');
    assert.ok(response.visualFiles.every((f) => f.format === 'sfdt'));
  }
  reports.api.call = async (path, op) => {
    if (path.endsWith('/docx')) throw new Error('converter unavailable');
    return original(path, op);
  };
  const partial = await visual.pick();
  assert.equal(partial.visualFiles.length, 1);
  assert.deepEqual(partial.visualFailures, [{ name: 'report.docx', reason: 'unavailable' }]);
  await assert.rejects(visual.run(run(files)), /converter unavailable/);
  assert.throws(() => visual.approve(job.id));
  const count = conversions.length;
  job.outputs[0].sha256 = digest('other');
  reports.api.call = original;
  await assert.rejects(visual.run(run(files)), /verification failed/);
  assert.equal(conversions.length, count);
  assert.throws(() => visual.approve(job.id));
});
test('stop and teardown invalidate in-flight preview requests', async (t) => {
  const { visual, reports } = await fixture(t);
  const original = reports.api.call;
  reports.api.call = async (path, op) => {
    const result = await original(path, op);
    reports.stop();
    return result;
  };
  await assert.rejects(visual.pick(), { name: 'AbortError' });
  assert.equal(reports.status.stage, 'idle');
  reports.api.call = async (path, op) => {
    const result = await original(path, op);
    visual.discard([]);
    return result;
  };
  await assert.rejects(visual.pick(), /session changed/);
});

test('partial additions isolate safe failure codes and allow another pick', async (t) => {
  const { visual, reports, paths, folder } = await fixture(t);
  const convert = reports.api.call;
  paths.push(join(folder, 'missing.xlsx'));
  for (const reason of ['busy', 'invalid', 'size', 'unavailable']) {
    reports.api.call = async (path, op) => {
      if (path.endsWith('/xlsx')) throw new PreviewProblem(reason, 'SECRET ' + folder);
      return convert(path, op);
    };
    const partial = await visual.pick();
    assert.deepEqual(partial.visualFailures, [
      { name: 'sample.XLSX', reason },
      { name: 'missing.xlsx', reason: 'read' },
    ]);
    assert.equal(partial.visualFiles.length, 1);
    assert.equal(partial.visualDiagnostics.failedCount, 2);
    assert.equal(JSON.stringify(partial).includes(folder), false);
    const log = await readFile(join(folder, 'visual-failures.jsonl'), 'utf8');
    assert.doesNotMatch(log, /SECRET|sample|missing|report|input1/);
    assert.ok(!log.includes(folder));
    for (const line of log.trim().split('\n'))
      assert.deepEqual(Object.keys(JSON.parse(line)).sort(), [
        'bytes',
        'elapsedMs',
        'phase',
        'reason',
        'time',
      ]);
  }
  paths.splice(1);
  reports.api.call = convert;
  const retry = await visual.pick();
  assert.equal(retry.visualFailures.length, 0);
  assert.equal(retry.visualFiles[0].name, 'sample.XLSX');
  const fetched = await visual.preview(retry.visualFiles[0].id);
  assert.deepEqual(fetched.preview, { format: 'spreadsheet', data: '{"converted":true}' });
  assert.equal(typeof fetched.memoryPressure, 'boolean');
});
test('pressure spills encrypted private files and clears data on removal and teardown', async (t) => {
  const { visual, folder, run, job } = await fixture(t, () => true);
  const { visualFiles, visualDiagnostics } = await visual.pick();
  assert.equal(visualDiagnostics.memoryBytes, 0);
  assert.equal(visualDiagnostics.spillBytes, visualFiles[0].bytes * 2);
  const dirs = async () => (await readdir(folder)).filter((f) => f.startsWith('visual-previews-'));
  const dir = join(folder, (await dirs())[0]);
  const blobs = await readdir(dir);
  assert.equal(blobs.length, 2);
  if (process.platform !== 'win32') assert.equal((await stat(dir)).mode & 0o777, 0o700);
  for (const name of blobs) {
    const path = join(dir, name);
    if (process.platform !== 'win32') assert.equal((await stat(path)).mode & 0o777, 0o600);
    const stored = await readFile(path);
    assert.equal(stored.includes('converted'), false);
  }
  const [input, other] = visualFiles;
  assert.equal((await visual.preview(input.id)).preview.data, '{"converted":true}');
  visual.discard([other.id]);
  await assert.rejects(visual.preview(other.id), /no longer/);
  assert.equal((await readdir(dir)).length, 1);
  const output = (await visual.run(run([input.id]))).visualFiles[0];
  await visual.preview(output.id);
  visual.approve(job.id);
  for (const name of await readdir(dir))
    await writeFile(join(dir, name), Buffer.alloc(output.bytes));
  await assert.rejects(visual.preview(output.id), /unavailable/);
  assert.throws(() => visual.approvedResult(job.id));
  assert.throws(() => visual.approve(job.id));
  visual.discard([input.id]);
  await assert.rejects(visual.preview(output.id), /no longer/);
  assert.deepEqual(await dirs(), []);
});
test('sets above 32 MiB spill to disk, startup sweeps only stale encrypted files', async (t) => {
  const { visual, folder, reports, paths } = await fixture(t);
  const data = 'x'.repeat(8 * 1024 * 1024);
  paths.splice(1, 1, ...Array(4).fill(paths[0]));
  reports.api.call = async () => ({ format: 'spreadsheet', data });
  const batch = await visual.pick();
  assert.equal(batch.visualFiles.length, 5);
  assert.equal(batch.visualDiagnostics.memoryBytes, 32 * 1024 * 1024);
  assert.equal(batch.visualDiagnostics.spillBytes, data.length);
  assert.equal((await visual.preview(batch.visualFiles[4].id)).preview.data, data);
  const dir = (await readdir(folder)).find((f) => f.startsWith('visual-previews-'));
  cleanAbandonedPreviews(folder);
  assert.ok(!(await readdir(folder)).includes(dir));
  assert.equal(await readFile(paths[0], 'utf8'), 'input1');
});
test('failure diagnostics rotate and do not contain document details', async (t) => {
  const { folder, cache } = await fixture(t);
  for (let i = 0; i < 800; i++) cache.log('input', 'invalid', 400, performance.now());
  for (const file of ['visual-failures.jsonl', 'visual-failures.jsonl.1']) {
    const info = await stat(join(folder, file));
    assert.ok(info.size > 0 && info.size <= 65536);
    if (process.platform !== 'win32') assert.equal(info.mode & 0o777, 0o600);
  }
});
test('cancellation rolls back earlier encrypted conversions in the batch', async (t) => {
  const { visual, reports, folder } = await fixture(t, () => true);
  const convert = reports.api.call;
  reports.api.call = async (path, options) => {
    if (path.endsWith('/docx')) reports.stop();
    else return convert(path, options);
  };
  await assert.rejects(visual.pick(), { name: 'AbortError' });
  assert.equal(
    (await readdir(folder)).some((name) => name.startsWith('visual-previews')),
    false,
  );
  reports.api.call = convert;
  const batch = await visual.pick();
  assert.equal(batch.visualDiagnostics.inputCount, 2);
  visual.clear();
  assert.equal(
    (await readdir(folder)).some((name) => name.startsWith('visual-previews')),
    false,
  );
});
test('preview queue works during uploads and invalidates reads after discard', async (t) => {
  const { visual, reports } = await fixture(t, () => true);
  const [first, second] = (await visual.pick()).visualFiles;
  const convert = reports.api.call;
  reports.api.call = async (path, op) => {
    const response = await visual.preview(first.id);
    assert.equal(response.preview.format, 'spreadsheet');
    assert.equal(reports.status.stage, 'uploading');
    return convert(path, op);
  };
  await visual.pick();
  const fetch = visual.preview(first.id);
  const other = visual.preview(second.id);
  visual.discard([second.id]);
  await assert.rejects(other, /no longer/);
  assert.equal((await fetch).preview.format, 'spreadsheet');
  await assert.rejects(visual.preview(randomUUID()), /no longer/);
  assert.equal((await visual.preview(first.id)).preview.format, 'spreadsheet');
});
test('input and output aggregate caps are separate and counted in UTF-8 bytes', async (t) => {
  const { reports, paths, job, run } = await fixture(t);
  const data = 'á'.repeat(8 * 1024 * 1024);
  paths.splice(1, 1, ...Array(16).fill(paths[0]));
  const api = reports.api.call;
  reports.api.call = (path, op) =>
    path.endsWith('/xlsx') ? Promise.resolve({ format: 'spreadsheet', data }) : api(path, op);
  // The real cache is tested separately; avoid writing 256 MiB in a budget test.
  const visual = new VisualSession(reports, async () => paths, {
    store: async () => {},
    remove: () => {},
    log: () => {},
    diagnostics: () => ({ memoryBytes: 0, spillBytes: 0 }),
  });
  const batch = await visual.pick();
  assert.equal(batch.visualFiles.length, 16);
  assert.equal(batch.visualFiles[0].bytes, 16 * 1024 * 1024);
  assert.deepEqual(batch.visualFailures, [{ name: 'sample.XLSX', reason: 'limit' }]);
  const reply = await visual.run(run(batch.visualFiles.map((f) => f.id)));
  assert.equal(reply.visualFiles[0].name, job.outputs[0].name);
});

test('a visual clarification can be manually retried after transport loss and never answers stale turns', async (t) => {
  const { visual, reports, job, run } = await fixture(t);
  const files = (await visual.pick()).visualFiles.map((f) => f.id);
  const first = { id: randomUUID(), question: 'Which row?' };
  const second = { id: randomUUID(), question: 'Which column?' };
  const sent = [];
  reports.submit = async (start) => {
    if ('script' in start) return { id: job.id, question: first };
    sent.push(start);
    if (sent.length === 1)
      throw Object.assign(new Error('transport details'), { code: 'ECONNRESET' });
    if (sent.length === 2) return { id: job.id, question: second };
    throw new Error('Run cancelled.');
  };
  const asked = await visual.run(run(files));
  assert.equal(asked.execution.questions, undefined);
  const answer = { ...run(files), parent: job.id, questionId: first.id, message: 'Row 1' };
  await assert.rejects(visual.run({ ...answer, parent: randomUUID() }), /again/);
  const failure = await visual.run(answer);
  assert.equal(failure.retryClarification, true);
  assert.equal(failure.connection, 'offline');
  assert.equal(sent.length, 1);
  assert.equal((await visual.run(answer)).execution.question, second.id);
  assert.deepEqual(sent[0], sent[1]);
  await assert.rejects(visual.run(answer), /again/);
  const next = { ...answer, questionId: second.id, message: 'Column A' };
  await assert.rejects(visual.run(next), /cancelled/);
  await assert.rejects(visual.run(next), /again/);
  assert.equal(sent.length, 3);
  assert.throws(() => visual.approve(job.id));
});
test('discard while replying prevents restoring a question after transport failure', async (t) => {
  const { visual, reports, job, run } = await fixture(t);
  const files = (await visual.pick()).visualFiles.map((f) => f.id);
  const question = { id: randomUUID(), question: 'Which date?' };
  reports.submit = async (start) => {
    if ('script' in start) return { id: job.id, question };
    visual.discard([]);
    throw Object.assign(new Error('transport details'), { code: 'ECONNRESET' });
  };
  await visual.run(run(files));
  const answer = { ...run(files), parent: job.id, questionId: question.id, message: '27 Nov' };
  await assert.rejects(visual.run(answer), /session changed/);
  await assert.rejects(visual.run(answer), /again/);
});

test('one multi-select keeps all valid formats before and after independent conversion failures', async (t) => {
  const { paths, folder, visual, reports, run } = await fixture(t);
  const names = [
    'one.xlsx',
    'two.docx',
    'invalid.xlsx',
    'three.xlsm',
    'four.xls',
    'large.docx',
    'five.xlsx',
    'six.docx',
  ];
  paths.splice(0, paths.length, ...names.map((name) => join(folder, name)));
  for (const [i, path] of paths.entries()) await writeFile(path, Buffer.alloc(1024 * 1024, i));
  const received = [];
  reports.api.call = async (path, options) => {
    const i = options.body[0];
    received.push(i);
    if (i === 2) throw new PreviewProblem('invalid', 'Rejected');
    if (i === 5) throw new PreviewProblem('previewLimit', 'Too large');
    return { format: path.endsWith('docx') ? 'sfdt' : 'spreadsheet', data: JSON.stringify({ i }) };
  };
  const { visualFiles, visualFailures } = await visual.pick();
  assert.deepEqual(received, [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(visualFailures, [
    { name: 'invalid.xlsx', reason: 'invalid' },
    { name: 'large.docx', reason: 'previewLimit' },
  ]);
  const kept = [0, 1, 3, 4, 6, 7];
  assert.deepEqual(
    visualFiles.map((f) => f.name),
    kept.map((i) => names[i]),
  );
  for (const [index, file] of visualFiles.entries()) {
    const { preview } = await visual.preview(file.id);
    assert.equal(JSON.parse(preview.data).i, kept[index]);
  }
  reports.submit = async ({ inputs }) => {
    assert.deepEqual(
      inputs.map((i) => i.file.bytes[0]),
      kept,
    );
    return { id: randomUUID(), question: { id: randomUUID(), question: 'Proceed?' } };
  };
  assert.equal((await visual.run(run(visualFiles.map((f) => f.id)))).execution.summary, 'Proceed?');
});
