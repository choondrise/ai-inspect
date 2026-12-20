import { supportConfig } from './support-config.mjs';
import { build } from 'esbuild';
import { readFile, writeFile, copyFile, mkdir } from 'node:fs/promises';
const dir = 'dist/desktop';
await mkdir(dir, { recursive: true });
await build({
  entryPoints: ['electron/main.ts', 'electron/preload.ts'],
  platform: 'node',
  bundle: true,
  external: ['electron'],
  format: 'cjs',
  outExtension: { '.js': '.cjs' },
  outdir: dir,
  target: 'node22',
});
const result = await build({
  entryPoints: ['src/desktop/app.tsx'],
  bundle: true,
  platform: 'browser',
  define: {
    __SYNCFUSION_KEY__: JSON.stringify(process.env.SYNCFUSION_JS_LICENSE_KEY ?? ''),
    __SUPPORT__: JSON.stringify(supportConfig(process.env)),
    __APP_VERSION__: JSON.stringify(JSON.parse(await readFile('package.json', 'utf8')).version),
  },
  format: 'esm',
  target: 'es2022',
  jsx: 'automatic',
  minify: true,
  metafile: true,
  outdir: dir,
  loader: { '.png': 'dataurl' },
});
for (const path of Object.keys(result.metafile.inputs)) {
  if (
    path.includes('features/review/') ||
    path.includes('simulated-documents') ||
    path.endsWith('Workspace.tsx')
  )
    throw new Error('Review module reached desktop bundle');
}
await copyFile('assets/branding/ai-inspect-logo.png', dir + '/icon.png');
await writeFile(
  dir + '/index.html',
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AI Inspect</title><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>',
);
