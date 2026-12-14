import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

export function revision(version, store) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  const head = git('rev-parse', 'HEAD');
  assert.match(head, /^[a-f0-9]{40}$/);
  if (store) {
    assert.equal(git('status', '--porcelain'), '', 'Store build requires a clean checkout');
    assert.equal(
      git('rev-parse', 'refs/tags/v' + version + '^{commit}'),
      head,
      'Store tag mismatch',
    );
  }
  return head;
}

export async function digest(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

// Capture only the packaged Electron runtime and sealed application, never the project directory.
export async function payload(root) {
  const files = [];
  async function visit(relative) {
    for (const entry of await readdir(join(root, relative), { withFileTypes: true })) {
      const path = relative + entry.name;
      if (entry.isDirectory() && ['locales', 'resources'].includes(path)) {
        await visit(path + '/');
        continue;
      }
      assert.ok(entry.isFile(), 'Unexpected directory or symbolic link');
      assert.ok(
        [
          'AI Inspect.exe',
          'resources/app.asar',
          'LICENSE',
          'LICENSES.chromium.html',
          'version',
          'vk_swiftshader_icd.json',
        ].includes(path) ||
          [
            'vk_swiftshader.dll',
            'resources.pak',
            'ffmpeg.dll',
            'electron_wer.dll',
            'd3dcompiler_47.dll',
            'vulkan-1.dll',
            'v8_context_snapshot.bin',
            'snapshot_blob.bin',
            'icudtl.dat',
            'chrome_200_percent.pak',
            'chrome_100_percent.pak',
            'dxcompiler.dll',
            'dxil.dll',
            'libEGL.dll',
            'libGLESv2.dll',
          ].includes(path) ||
          /^locales\/[a-zA-Z0-9-]+\.pak$/.test(path),
        'Unexpected file in Windows build',
      );
      files.push(path);
    }
  }
  await visit('');
  for (const name of [
    'AI Inspect.exe',
    'resources/app.asar',
    'locales/en-US.pak',
    'locales/hr.pak',
  ])
    assert.ok(files.includes(name), 'Missing ' + name);
  const result = {};
  for (const file of files.sort()) result[file] = await digest(join(root, file));
  return result;
}
