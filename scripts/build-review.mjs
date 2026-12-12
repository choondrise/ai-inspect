import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const folder = resolve('dist');
const source = await readFile(resolve(folder, 'index.html'), 'utf8');
const scriptTag = /<script type="module" crossorigin src="\.\/([^"]+)"><\/script>/;
const styleTag = /<link rel="stylesheet" crossorigin href="\.\/([^"]+)">/;
const scriptPath = scriptTag.exec(source)?.[1];
const stylePath = styleTag.exec(source)?.[1];
if (!scriptPath || !stylePath)
  throw new Error('Could not find Vite’s local script and stylesheet.');

const raw = await readFile(resolve(folder, scriptPath), 'utf8');
const script = raw.replace(/<\/script/gi, '<\\/script');
const style = await readFile(resolve(folder, stylePath), 'utf8');
const hash = (value) => createHash('sha256').update(value).digest('base64');
const policy = [
  "default-src 'none'",
  `script-src 'sha256-${hash(script)}'`,
  `style-src 'sha256-${hash(style)}'`,
  'img-src data: blob:',
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');
const result = source
  .replace(
    '<meta charset="UTF-8">',
    `<meta charset="UTF-8">\n    <meta http-equiv="Content-Security-Policy" content="${policy}">`,
  )
  .replace(scriptTag, () => `<script type="module">${script}</script>`)
  .replace(styleTag, () => `<style>${style}</style>`);
await writeFile(resolve('AI Inspect - Design Review.html'), result);
