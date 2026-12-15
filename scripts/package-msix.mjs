import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { constants } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { manifest, msixVersion, packageIdentity, squareLogo } from './msix.mjs';
import { digest, payload, revision } from './windows-payload.mjs';
import { supportConfig } from './support-config.mjs';

const target = process.argv[2];
const identity = packageIdentity(target, process.env);
const store = target === 'store';
const support = supportConfig(process.env, store);
assert.equal(process.platform, 'win32', 'Use Windows x64 with Windows SDK 10.0.26100.0');
const sdk = '10.0.26100.0';
const tool = join(
  process.env['ProgramFiles(x86)'],
  'Windows Kits',
  '10',
  'bin',
  sdk,
  'x64',
  'makeappx.exe',
);
const source = 'dist/windows/AI Inspect-win32-x64';
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const packageVersion = msixVersion(version);
const commit = revision(version, store);
const files = await payload(source);
assert.deepEqual(
  JSON.parse(await readFile('dist/windows-build.json', 'utf8')),
  { version, revision: commit, support, files },
  'The Windows package or configuration changed. Run npm run windows:test-build again.',
);
const name = 'AI-Inspect-' + target + '-x64.msix';
const root = await mkdtemp(join(tmpdir(), 'ai-msix-'));
try {
  const stage = join(root, 'stage');
  const unpacked = join(root, 'unpacked');
  const output = join(root, name);
  for (const folder of ['resources', 'locales', 'Assets'])
    await mkdir(join(stage, folder), { recursive: true });
  for (const file of Object.keys(files)) await copyFile(join(source, file), join(stage, file));
  const artwork = PNG.sync.read(await readFile('assets/branding/ai-inspect-logo.png'));
  const logos = { StoreLogo: 50, Square44x44Logo: 44, Square150x150Logo: 150 };
  for (const [logo, size] of Object.entries(logos)) {
    const path = 'Assets/' + logo + '.png';
    await writeFile(join(stage, path), squareLogo(artwork, size));
    files[path] = await digest(join(stage, path));
  }
  await writeFile(join(stage, 'AppxManifest.xml'), manifest(identity, version));
  files['AppxManifest.xml'] = await digest(join(stage, 'AppxManifest.xml'));
  execFileSync(tool, ['pack', '/h', 'SHA256', '/d', stage, '/p', output], { stdio: 'inherit' });
  execFileSync(tool, ['unpack', '/p', output, '/d', unpacked], { stdio: 'inherit' });
  for (const [file, expected] of Object.entries(files))
    assert.equal(await digest(join(unpacked, file)), expected, 'MSIX payload mismatch: ' + file);
  const evidence = {
    target,
    identity,
    version,
    packageVersion,
    commit,
    sdk,
    toolSha256: await digest(tool),
    sha256: await digest(output),
    file: name,
    files,
  };
  await mkdir('dist/msix', { recursive: true });
  const destination = join('dist/msix', name);
  await copyFile(output, destination, store ? constants.COPYFILE_EXCL : 0);
  await writeFile(destination + '.json', JSON.stringify(evidence, null, 2), {
    flag: store ? 'wx' : 'w',
  });
  console.log('Verified unsigned MSIX', target, commit, packageVersion, sdk, evidence.sha256);
} finally {
  await rm(root, { recursive: true, force: true, maxRetries: 3 });
}
