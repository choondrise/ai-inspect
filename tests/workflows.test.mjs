import assert from 'node:assert/strict';
import test from 'node:test';
import { isSupportedFilename } from '../src/features/workflows/FileTypeIcon.tsx';
import {
  setupSchema,
  trialChecks,
  workflows,
  refreshedWorkflow,
  demoInputs,
} from '../src/features/workflows/model.ts';
import {
  createDemoArchive,
  createDemoFile,
  demoOutput,
} from '../src/features/workflows/simulated-documents.ts';

test('file support is independent of case and naming patterns', () => {
  for (const ext of ['doc', 'DOCX', 'xls', 'Xlsx', 'pdf', 'txt', 'jpeg', 'JPG', 'png'])
    assert.ok(isSupportedFilename('Arbitrary 1.2.' + ext));
  for (const name of ['report.docx.exe', 'archive.zip', 'xlsx', 'file.', ''])
    assert.equal(isSupportedFilename(name), false);
});
test('calendar dates are validated independently of template names', () => {
  const files = { workbook: 'Recent.xlsx', template: 'Template 2040.docx' };
  for (const date of ['2024-02-29', '2040-01-01', '2050-12-31'])
    assert.ok(setupSchema.safeParse({ files, date }).success);
  for (const date of ['2025-02-29', '2026-02-31', ''])
    assert.equal(setupSchema.safeParse({ files, date }).success, false);
});
test('the issue scenario flags source values and preserves optional check choices', () => {
  assert.deepEqual(
    trialChecks(true, false)
      .filter((c) => !c.passed && c.critical)
      .map((c) => c.label),
    ['Source values'],
  );
  assert.equal(trialChecks(false, true).length, 4);
  assert.equal(trialChecks(false, false).length, 3);
  assert.ok(trialChecks(false, true).every((c) => c.passed));
});
test('catalog inputs and outputs integrate with the download generators', async () => {
  const catalog = [...workflows, refreshedWorkflow];
  assert.equal(new Set(catalog.map((w) => w.id)).size, 6);
  for (const workflow of catalog) {
    for (const role of workflow.inputRoles)
      for (const option of demoInputs[role].options) assert.ok(isSupportedFilename(option.name));
    const outputs = workflow.outputs.map((kind, index) => demoOutput(kind, '2027-01-04', index));
    assert.equal(new Set(outputs.map((o) => o.name)).size, outputs.length);
    const archive = Buffer.from(await createDemoArchive(outputs).arrayBuffer());
    assert.equal(archive.readUInt16LE(archive.length - 12), outputs.length);
    for (const output of outputs) {
      const file = Buffer.from(await createDemoFile(output).arrayBuffer());
      assert.ok(archive.includes(output.name) && archive.includes(file));
      assert.deepEqual(file, Buffer.from(output.create()));
    }
  }
});
test('trial files are distinguishable from the examples', () => {
  for (const kind of ['inspection-report', 'follow-up-summary', 'batch-extract']) {
    const trial = demoOutput(kind, '2026-11-27', 0, true);
    assert.match(Buffer.from(trial.create()).toString(), /Trial output/);
    assert.notDeepEqual(trial.create(), demoOutput(kind, '2026-11-27', 0).create());
  }
});

test('assistant examples allow unambiguous renames and preserve exact assignments', async () => {
  const { exampleMatches } = await import('../src/features/workflows/exampleMatches.ts');
  assert.deepEqual(
    [...exampleMatches(['new.docx', 'same.docx'], ['same.docx', 'old.docx'])],
    [
      ['new.docx', 'old.docx'],
      ['same.docx', 'same.docx'],
    ],
  );
  assert.equal(exampleMatches(['a.docx', 'b.docx'], ['x.docx']).size, 0);
  assert.equal(exampleMatches(['a.docx'], ['x.docx', 'y.docx']).size, 0);
  assert.equal(exampleMatches(['a.docx'], ['x.xlsx']).size, 0);
});
