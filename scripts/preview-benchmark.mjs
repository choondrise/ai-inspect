// Run after desktop:build. Optional argv: synthetic converter JSON and desktop bundle directory.
// Measure app metrics (sum of working sets can count shared pages more than once)
// and click-to-visible-content latency. No live server, storage or account is used.
import assert from 'node:assert/strict';
import { readFile, realpath } from 'node:fs/promises';
import { resolve } from 'node:path';
import { _electron as electron } from 'playwright';
import { withWelcomeProfile } from './welcome.mjs';

const bundle = resolve(process.argv[3] ?? 'dist/desktop');
const count = 8;
const generatedRows = 11000;
const cols = 16;
const generatedSheets = Number(process.env.BENCHMARK_SHEETS ?? 1);
assert.ok([1, 12, 20].includes(generatedSheets));
const rowsPerSheet = Math.floor(generatedRows / generatedSheets);
const data = process.argv[2]
  ? JSON.parse(await readFile(process.argv[2], 'utf8')).data
  : JSON.stringify({
      Workbook: {
        sheets: Array.from({ length: generatedSheets }, (_, index) => ({
          name: 'Sheet' + (index + 1),
          usedRange: { rowIndex: rowsPerSheet - 1, colIndex: cols - 1 },
          rows: Array.from({ length: rowsPerSheet }, (_, i) => ({
            cells: Array.from({ length: cols }, (_, j) => ({
              value: String((i * 97 + j * 17) % 10000),
            })),
          })),
        })),
      },
    });
const sheets = JSON.parse(data).Workbook.sheets;
const book = sheets[0];
const rows = sheets.reduce((sum, s) => sum + s.rows.length, 0);
const lazy = (await readFile(resolve(bundle, 'main.cjs'), 'utf8')).includes('"visualPreview"');
assert.ok([1, 12, 20].includes(sheets.length));
assert.equal(book.rows[0].cells.length, cols);
assert.ok(Buffer.byteLength(data) * count <= 32 * 1024 * 1024);

async function snapshot(app, page) {
  const memory = await app.evaluate(({ app, BrowserWindow }) => {
    const pid = BrowserWindow.getAllWindows()[0].webContents.getOSProcessId();
    const metrics = app.getAppMetrics();
    return {
      rendererMiB: Math.round(metrics.find((m) => m.pid === pid).memory.workingSetSize / 1024),
      appMiB: Math.round(metrics.reduce((n, m) => n + m.memory.workingSetSize, 0) / 1024),
    };
  });
  const session = await page.context().newCDPSession(page);
  try {
    const { usedSize } = await session.send('Runtime.getHeapUsage');
    return { ...memory, jsHeapMiB: Math.round(usedSize / 1048576) };
  } finally {
    await session.detach();
  }
}
async function switchTo(page, button, index, sheet = 0) {
  await button.evaluate((node) =>
    node.addEventListener(
      'click',
      () => {
        window.benchmarkStart = window.performance.now();
      },
      { once: true, capture: true },
    ),
  );
  await button.click();
  const finished = await page.waitForFunction(
    (value) => {
      const cell = document.querySelector('[data-preview-ready=true] .e-sheet-content .e-cell');
      if (!cell?.getClientRects().length || cell.textContent.trim() !== value) return false;
      return new Promise((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() =>
            resolve(
              cell.isConnected && cell.getClientRects().length
                ? Math.round(window.performance.now() - window.benchmarkStart)
                : false,
            ),
          ),
        ),
      );
    },
    String(7001 + index + sheet * 100),
  );
  const ms = await finished.jsonValue();
  await finished.dispose();
  return ms;
}
function summary(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return { ms: values, median: (sorted[3] + sorted[4]) / 2, max: sorted.at(-1) };
}
await withWelcomeProfile(async (args, profile) => {
  const app = await electron.launch({
    chromiumSandbox: true,
    args: [
      '--disable-gpu',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--lang=en-US',
      ...args.slice(0, -1),
      resolve(bundle, 'main.cjs'),
    ],
  });
  try {
    assert.equal(
      await realpath(await app.evaluate(({ app }) => app.getPath('userData'))),
      await realpath(profile),
    );
    const page = await app.firstWindow();
    page.setDefaultTimeout(45000);
    await page.getByText('Welcome to AI Inspect').waitFor();
    await app.evaluate(
      ({ ipcMain }, { data, count, lazy }) => {
        const cache = new Map();
        const build = () => {
          const parsed = JSON.parse(data);
          return Array.from({ length: count }, (_, i) => {
            const name = 'Synthetic-' + (i + 1) + '.xlsx';
            const id = '00000000-0000-4000-8000-00000000000' + i;
            parsed.Workbook.sheets.forEach((s, j) => {
              s.rows[0].cells[0].value = String(7001 + i + j * 100);
            });
            const preview = { format: 'spreadsheet', data: JSON.stringify(parsed) };
            if (!lazy) return { id, name, preview };
            cache.set(id, preview);
            return { id, name, format: preview.format, bytes: Buffer.byteLength(preview.data) };
          });
        };
        ipcMain.removeHandler('desktop:command');
        ipcMain.handle('desktop:command', (_event, { action, operation }) => {
          if (action === 'catalog')
            return {
              connection: 'online',
              catalog: [],
              visualPreviewSupported: true,
              authoring: true,
            };
          if (action === 'workflow') {
            if (operation.kind === 'visualPick') return { visualFiles: build() };
            if (operation.kind === 'visualPreview')
              return { preview: cache.get(operation.id), memoryPressure: false };
            if (operation.kind === 'visualDiscard') cache.clear();
          }
          return {};
        });
      },
      { data, count, lazy },
    );
    await page.reload();
    await page.addLocatorHandler(page.locator('.sf-license-validation-close'), async (close) =>
      close.click(),
    );
    const button = (name) => page.getByRole('button', { name, exact: true });
    await button('Visual processing').click();
    await button('Add documents').waitFor();
    const baseline = await snapshot(app, page);
    const initialMs = await switchTo(page, button('Add documents'), 0);
    const loaded = await snapshot(app, page);
    async function round(hot = false) {
      const values = [];
      for (let i = 1; i <= count; i++) {
        const index = hot ? (i % 2 === 1 ? count - 1 : 0) : i % count;
        values.push(await switchTo(page, button('Synthetic-' + (index + 1) + '.xlsx'), index));
      }
      return { ...summary(values), ...(await snapshot(app, page)) };
    }
    const first = await round();
    const repeat = await round();
    const hotPair = await round(true);
    let sheetSwitch;
    if (sheets.length > 1) {
      const active = page.locator('[data-preview-ready=true]');
      const tab = (i) =>
        active.locator('.e-sheet-tab-panel').getByText(sheets[i].name, { exact: true }).first();
      const timings = [];
      for (let i = 1; i <= count; i++) timings.push(await switchTo(page, tab(i % 2), 0, i % 2));
      await switchTo(page, tab(1), 0, 1);
      await switchTo(page, button('Synthetic-2.xlsx'), 1);
      await button('Synthetic-1.xlsx').click();
      const first = active.locator('.e-sheet-content .e-cell').first();
      await first.waitFor();
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      const actual = (await first.innerText()).trim();
      assert.ok(actual === '7001' || actual === '7101');
      if (lazy) assert.equal(actual, '7101');
      sheetSwitch = {
        ...summary(timings),
        restored: actual === '7101',
        ...(await snapshot(app, page)),
      };
    }
    // Jump to the last sheet, force eviction with three other documents and
    // verify the restored worksheet by its unique A1 value.
    if (lazy && sheets.length > 1) {
      const last = sheets.length - 1;
      await page.locator('[data-preview-ready=true] .e-spreadsheet').evaluate((node, index) => {
        const book = node.ej2_instances[0];
        book.activeSheetIndex = index;
        book.dataBind();
      }, last);
      await page.waitForFunction(
        (value) =>
          document
            .querySelector('[data-preview-ready=true] .e-sheet-content .e-cell')
            ?.textContent.trim() === value,
        String(7001 + 100 * last),
      );
      for (const index of [1, 2, 3])
        await switchTo(page, button('Synthetic-' + (index + 1) + '.xlsx'), index);
      await switchTo(page, button('Synthetic-1.xlsx'), 0, last);
      sheetSwitch.restoredAfterEviction = true;
    }
    await button('New visual processing').click();
    await button('Start new').click();
    await button('Add documents').waitFor();
    const reset = await snapshot(app, page);
    console.log(
      JSON.stringify({
        count,
        rows,
        cols,
        lazy,
        sheets: sheets.length,
        sheetSwitch,
        previewBytes: Buffer.byteLength(data),
        baseline,
        initialMs,
        loaded,
        first,
        repeat,
        hotPair,
        reset,
      }),
    );
  } finally {
    await app.close();
  }
});
