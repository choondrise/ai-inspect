import { packager } from '@electron/packager';
import {
  flipFuses,
  FuseVersion,
  FuseV1Options as F,
  FuseState,
  getCurrentFuseWire,
} from '@electron/fuses';
import { PNG } from 'pngjs';
import { copyFile, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';

// Each ICO entry holds a PNG scaled from the approved artwork.
function icon(source) {
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  const images = sizes.map((size, index) => {
    const output = new PNG({ width: size, height: size });
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const pixel =
          4 *
          (Math.floor(((y + 0.5) * source.height) / size) * source.width +
            Math.floor(((x + 0.5) * source.width) / size));
        source.data.copy(output.data, 4 * (y * size + x), pixel, pixel + 4);
      }
    const image = PNG.sync.write(output);
    const i = 6 + index * 16;
    header.writeUInt8(size % 256, i);
    header.writeUInt8(size % 256, i + 1);
    header.writeUInt16LE(1, i + 4);
    header.writeUInt16LE(32, i + 6);
    header.writeUInt32LE(image.length, i + 8);
    header.writeUInt32LE(offset, i + 12);
    offset += image.length;
    return image;
  });
  return Buffer.concat([header, ...images]);
}
const dir = await mkdtemp(resolve('dist/staging-'));
const { name, version, productName, devDependencies } = JSON.parse(
  await readFile('package.json', 'utf8'),
);
await writeFile(
  join(dir, 'package.json'),
  JSON.stringify({ name, version, productName, main: 'main.cjs' }),
);
for (const file of ['app.js', 'app.css', 'index.html', 'icon.png', 'main.cjs', 'preload.cjs'])
  await copyFile(join('dist/desktop', file), join(dir, file));
const ico = resolve('dist/ai-inspect.ico');
await writeFile(ico, icon(PNG.sync.read(await readFile(join(dir, 'icon.png')))));
const [out] = await packager({
  dir,
  name: productName,
  platform: 'win32',
  arch: 'x64',
  electronVersion: devDependencies.electron,
  icon: ico,
  asar: true,
  prune: false,
  overwrite: true,
  out: resolve('dist/windows'),
});
const exe = join(out, productName + '.exe');
const switches = {
  [F.RunAsNode]: false,
  [F.EnableCookieEncryption]: true,
  [F.EnableNodeOptionsEnvironmentVariable]: false,
  [F.EnableNodeCliInspectArguments]: false,
  [F.EnableEmbeddedAsarIntegrityValidation]: true,
  [F.OnlyLoadAppFromAsar]: true,
  [F.GrantFileProtocolExtraPrivileges]: false,
};
await flipFuses(exe, { version: FuseVersion.V1, ...switches });
const actual = await getCurrentFuseWire(exe);
for (const [id, value] of Object.entries(switches))
  assert.equal(actual[id], value ? FuseState.ENABLE : FuseState.DISABLE);
console.log('Verified Windows test binary and Electron fuses', exe);
