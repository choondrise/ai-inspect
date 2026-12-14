import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { PNG } from 'pngjs';
import { manifest, msixVersion, packageIdentity, squareLogo } from '../scripts/msix.mjs';
import { payload } from '../scripts/windows-payload.mjs';

const identity = {
  AI_INSPECT_PACKAGE_NAME: 'Example.AIInspect',
  AI_INSPECT_PUBLISHER: 'CN=12121212-1234-1234-1234-123456789abc',
  AI_INSPECT_PUBLISHER_DISPLAY_NAME: 'A & B <Č>',
};

test('MSIX version mapping preserves order, leaves revision zero and rejects overflow', () => {
  assert.equal(msixVersion('0.2.0'), '1.2.0.0');
  assert.equal(msixVersion('1.0.0'), '2.0.0.0');
  assert.equal(msixVersion('65534.65535.65535'), '65535.65535.65535.0');
  for (const input of [
    '0.2',
    '1.2.3-beta',
    '0.2.0.1',
    '01.1.1',
    '65535.1.1',
    '1.65536.0',
    '1.0.65536',
  ])
    assert.throws(() => msixVersion(input));
});

test('MSIX test builds ignore production identity and Store builds fail closed', () => {
  const testIdentity = packageIdentity('test', identity);
  assert.equal(testIdentity.name, 'AIInspect.PackagingTest');
  for (const bad of [
    { AI_INSPECT_PACKAGE_NAME: testIdentity.name },
    { AI_INSPECT_PACKAGE_NAME: 'bad"name' },
    { AI_INSPECT_PUBLISHER: 'CN=local' },
    { AI_INSPECT_PUBLISHER_DISPLAY_NAME: '\n' },
    { AI_INSPECT_PUBLISHER_DISPLAY_NAME: 'ms-resource:alias' },
  ])
    assert.throws(() => packageIdentity('store', { ...identity, ...bad }));
  assert.throws(() => packageIdentity('store', {}));
  assert.throws(() => packageIdentity(undefined, identity));
  const xml = manifest(packageIdentity('store', identity), '0.2.0');
  assert.ok(xml.includes('Name="Example.AIInspect"'));
  assert.ok(xml.includes('A &amp; B &lt;Č&gt;'));
  assert.ok(xml.includes('Executable="AI Inspect.exe"'));
  assert.ok(xml.includes('ProcessorArchitecture="x64"'));
  assert.ok(xml.includes('Language="hr-HR"'));
  assert.ok(xml.includes('Language="en-US"'));
  assert.deepEqual(xml.match(/<[^<>]*Capability [^<>]*>/g), [
    '<rescap:Capability Name="runFullTrust"/>',
  ]);
});

test('Store logo and Start images use the approved artwork at manifest dimensions', async () => {
  const source = PNG.sync.read(await readFile('assets/branding/ai-inspect-logo.png'));
  for (const size of [44, 50, 150]) {
    const image = PNG.sync.read(squareLogo(source, size));
    assert.equal(image.width, size);
    assert.equal(image.height, size);
    assert.ok(new Set(image.data).size > 2);
  }
});

test('only the packaged runtime and sealed application enter MSIX staging', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'inspect-msix-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const folder of ['resources', 'locales']) await mkdir(join(root, folder));
  for (const file of [
    'AI Inspect.exe',
    'resources/app.asar',
    'locales/en-US.pak',
    'locales/hr.pak',
  ])
    await writeFile(join(root, file), 'synthetic');
  const original = await payload(root);
  await writeFile(join(root, 'AI Inspect.exe'), 'changed');
  assert.notDeepEqual(await payload(root), original);
  for (const file of [
    'client.docx',
    'installation.bin',
    'resources/app.asar.unpacked',
    'locales/token.json',
  ]) {
    const path = join(root, file);
    await writeFile(path, 'synthetic');
    await assert.rejects(payload(root), /Unexpected file/);
    await rm(path);
  }
  await rm(join(root, 'resources/app.asar'));
  await assert.rejects(payload(root), /Missing/);
});
