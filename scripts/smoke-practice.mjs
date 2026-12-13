import { _electron as electron } from 'playwright';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
assert.ok(process.argv[2], 'Pass the extracted practice folder as an argument.');
const kit = resolve(process.argv[2]);
const root = await mkdtemp(join(tmpdir(), 'inspect-practice-'));
let app, page;
async function launch() {
  const entry = process.platform === 'linux' ? 'scripts/launch-test.cjs' : '.';
  app = await electron.launch({ args: ['--lang=en-US', '--user-data-dir=' + root, entry] });
  page = await app.firstWindow();
  page.setDefaultTimeout(25000);
}
const button = (name) => page.getByRole('button', { name, exact: true });
const click = (name) => button(name).click();
const shot = async (name) => {
  if (process.env.INSPECT_SCREENSHOTS)
    await page.screenshot({
      path: join(process.env.INSPECT_SCREENSHOTS, name + '.png'),
      scale: 'css',
    });
};
try {
  await launch();
  await page.getByText('Welcome to AI Inspect').waitFor();
  await shot('welcome');
  await app.evaluate(
    ({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ filePaths: [file], canceled: false });
    },
    join(kit, 'Practice.json'),
  );
  await button('Configure connection').last().click();
  await page.getByText('Server connected').waitFor();
  await shot('catalog');
  await click('Settings');
  await shot('settings');
  await page.getByText('This server does not support account setup.').waitFor();
  await page.getByText('Some features need a server update. Contact your administrator.').waitFor();
  await click('Check connection');
  await click('Back');
  await page.getByRole('searchbox').fill('zz-no-match');
  await click('Refresh workflows');
  await page.getByText('No matching workflows').waitFor();
  await click('Clear search');
  for (const project of ['PIREKO', 'WE-KR']) {
    const folder = join(kit, project),
      dest = join(root, project + '.docx');
    const filenames = await readdir(folder);
    const workbook = filenames.find((name) => name.endsWith('.xlsx'));
    assert.ok(workbook);
    await app.evaluate(
      ({ dialog }, { folder, dest, excel, word }) => {
        dialog.showOpenDialog = async (_w, opt) => ({
          filePaths: [
            opt.properties.includes('openDirectory')
              ? folder
              : opt.title === 'Excel workbook'
                ? excel
                : word,
          ],
          canceled: false,
        });
        dialog.showSaveDialog = async () => ({ filePath: dest, canceled: false });
      },
      { folder, dest, excel: join(folder, workbook), word: join(folder, 'Prior report.docx') },
    );
    await click('Run Practice - ' + project);
    await click('Run workflow');
    await page.getByText('Choose the Excel workbook.').waitFor();
    if (project === 'PIREKO') {
      await click('Use saved folder');
      await click('Choose folder');
    } else {
      await click('Excel workbook');
      await click('Word template');
    }
    await page.getByText(/Prior report.docx/).waitFor();
    await page.getByLabel('Report date').fill('2026-11-27');
    assert.equal(
      await button('Word template').getAttribute('aria-description'),
      'Prior report.docx',
    );
    assert.equal(
      await page.getByLabel('Report date').getAttribute('aria-description'),
      '2026-11-27',
    );
    await click('Settings');
    await click('Hrvatski');
    await click('Natrag');
    await page.getByRole('heading', { name: 'Practice - ' + project }).waitFor();
    assert.equal(await page.getByLabel('Datum izvještaja').inputValue(), '2026-11-27');
    assert.equal(
      await button('Predložak programa Word').getAttribute('aria-description'),
      'Prior report.docx',
    );
    await page.getByText(/27\.\s*11\.\s*2026\./).waitFor();
    await click('Postavke');
    await click('English');
    await click('Back');
    assert.equal(await page.getByLabel('Report date').inputValue(), '2026-11-27');
    await shot(project);
    if (project === 'PIREKO') {
      await app.evaluate(
        ({ dialog }, dir) => {
          dialog.showOpenDialog = async () => ({ filePaths: [dir], canceled: false });
        },
        join(root, 'missing'),
      );
      await click('Choose folder');
      await page.getByText(/File or folder unavailable/).waitFor();
      assert.equal(await button('Word template').getAttribute('aria-description'), null);
      await click('Find latest files');
      await page.getByText(/Prior report.docx/).waitFor();
    }
    await click('Run workflow');
    await page.getByText('Files ready').waitFor();
    await shot('result');
    await click('Save');
    await page.getByText('Document saved.').waitFor();
    const example = (await readdir(join(kit, 'Practice'))).find(
      (n) => n.includes('_' + project + '_') && n.endsWith('.docx'),
    );
    assert.deepEqual(await readFile(dest), await readFile(join(kit, 'Practice', example)));
    await click('Run setup');
    assert.equal(await page.getByLabel('Report date').inputValue(), '2026-11-27');
    await page.getByText(/Prior report.docx/).waitFor();
    await click('Back to workflows');
    console.log('Verified', project);
  }
  await app.close();
  await launch();
  await click('Run Practice - PIREKO');
  await click('Use saved folder');
  await page.getByText('PIREKO', { exact: true }).waitFor();
  await click('Find latest files');
  await page.getByText(/Prior report.docx/).waitFor();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(720, 500));
  await page.waitForFunction(() => window.innerWidth <= 720);
  await shot('small');
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  );
  await click('Back to workflows');
  await page.getByText('Server connected').waitFor();
  await shot('small-catalog');
  console.log('Reopened with saved folder. Compact layout verified.');
} finally {
  await app?.close();
  await rm(root, { recursive: true, force: true });
}
