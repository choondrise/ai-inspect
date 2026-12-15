import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { contactPreview, pages } from './site.mjs';

const args = process.argv.slice(2);
if (args.length > 1 || (args.length && !['--preview-contact', '--publish-ready'].includes(args[0])))
  throw new Error('Usage: node release/build.mjs [--preview-contact | --publish-ready]');

const approved = args[0] === '--publish-ready';
const output = approved ? 'dist/public-site' : 'dist/site';
const files =
  args[0] === '--preview-contact'
    ? contactPreview(process.env)
    : pages(approved ? process.env : undefined);
files.push(['site.css', await readFile('release/site.css')]);

// Reuse the approved square mark at a small size for the header and favicon.
const source = PNG.sync.read(await readFile('assets/branding/ai-inspect-logo.png'));
const logo = new PNG({ width: 96, height: 96 });
for (let y = 0; y < logo.height; y++)
  for (let x = 0; x < logo.width; x++) {
    const pixel =
      4 *
      (Math.floor(((y + 0.5) * source.height) / logo.height) * source.width +
        Math.floor(((x + 0.5) * source.width) / logo.width));
    source.data.copy(logo.data, 4 * (y * logo.width + x), pixel, pixel + 4);
  }
files.push(['logo.png', PNG.sync.write(logo)]);
await mkdir(output, { recursive: true });
const allowed = new Set(files.map(([name]) => name));
for (const item of await readdir(output, { withFileTypes: true })) {
  if (!item.isFile() || !allowed.has(item.name))
    throw new Error('Unexpected site output. Build in a clean directory.');
}
for (const [name, data] of files) await writeFile(join(output, name), data);
console.log(
  approved
    ? 'Review dist/public-site before hosting.'
    : 'Local draft only. Open dist/site/index.html.',
);
