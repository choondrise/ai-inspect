import { _electron as electron } from 'playwright';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, readdir, mkdir, copyFile } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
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
async function completeTour() {
  const dialog = page.locator('.tour-overlay');
  for (let step = 1; step <= 40; step++) {
    await dialog
      .locator('.tour-section span')
      .filter({ hasText: new RegExp('^' + step + ' .* 40$') })
      .waitFor();
    await dialog.locator('.tour-skip').waitFor();
    await dialog.locator('.tour-focus').waitFor();
    await dialog.locator('.tour-next').click();
  }
  await dialog.waitFor({ state: 'detached' });
}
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
  await click('Configure connection');
  await page.getByRole('heading', { name: 'Your workflow library' }).waitFor();
  await completeTour();
  const sidebar = page.getByRole('navigation', { name: 'AI Inspect workspace' });

  assert.equal(await page.locator('.desktop > header').count(), 0);
  assert.equal(await page.locator('.app-footer').count(), 0);
  const settings = sidebar.getByRole('button', { name: 'Settings' });
  const bottomGap = () =>
    settings.evaluate(
      (el) => el.closest('nav').getBoundingClientRect().bottom - el.getBoundingClientRect().bottom,
    );
  assert.ok((await bottomGap()) < 150);
  const splitter = sidebar.getByRole('separator');
  await splitter.press('End');
  assert.equal(await splitter.getAttribute('aria-valuenow'), '19');
  await splitter.press('Enter');
  assert.ok((await bottomGap()) < 150);
  const expand = sidebar.getByRole('button', { name: 'Expand sidebar' });
  assert.equal(await expand.evaluate((el) => document.activeElement === el), true);
  await page.keyboard.press('Enter');
  assert.equal(await splitter.getAttribute('aria-valuenow'), '19');
  await sidebar.getByRole('button', { name: 'Collapse sidebar' }).click();
  await expand.click();
  assert.equal(await splitter.getAttribute('aria-valuenow'), '19');
  await splitter.press('Home');
  assert.equal(await sidebar.locator('.language-flag').count(), 0);

  await page.getByText('Server connected').waitFor();
  await shot('catalog');
  await click('Settings');
  await shot('settings');
  assert.match(await page.locator('[data-tour="about"]').innerText(), /AI Inspect · v\d+/);
  await click('Hrvatski');
  await click('Ponovno pokreni vodič');
  await page.getByRole('heading', { name: 'Vaši postupci' }).waitFor();
  await completeTour();
  await click('Postavke');
  await click('English');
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
    if (project === 'WE-KR')
      await app.evaluate(({ dialog }) => {
        const save = dialog.showSaveDialog;
        dialog.showSaveDialog = async (w, opt) => {
          globalThis.suggestedPath = opt.defaultPath;
          return save(w, opt);
        };
      });
    await click('Run Practice - ' + project);
    assert.equal(await button('Run workflow').count(), 0);
    await click('Review run details');
    await page.getByText('Choose the Excel workbook.').waitFor();
    await page.getByText('Choose the Word template.').waitFor();
    if (project === 'PIREKO') {
      await click('Use saved folder');
      await click('Choose folder');
    } else {
      await click('Excel workbook');
      await click('Word template');
    }
    await button('Word template').filter({ hasText: 'Prior report.docx' }).waitFor();
    assert.equal(
      await button('Word template').getAttribute('aria-description'),
      'Prior report.docx',
    );
    await shot(project + '-inputs');
    await click('Review run details');
    await page.getByRole('list', { name: 'Input files' }).getByText('Prior report.docx').waitFor();
    await page.getByLabel('Report date').fill('');
    await click('Run workflow');
    await page.getByText('Choose a valid date.').waitFor();
    assert.equal(await page.getByLabel('Report date').getAttribute('aria-invalid'), 'true');
    await page.getByLabel('Report date').fill('2026-11-27');
    await page.getByText('Choose a valid date.').waitFor({ state: 'hidden' });
    assert.equal(
      await page.getByLabel('Report date').getAttribute('aria-description'),
      '2026-11-27',
    );
    await click('Settings');
    await click('Hrvatski');
    await click('Natrag');
    await page.getByRole('heading', { name: 'Practice - ' + project }).waitFor();
    assert.equal(await page.getByLabel('Datum izvještaja').inputValue(), '2026-11-27');
    await page.getByText(/27\.\s*11\.\s*2026\./).waitFor();
    await click('Natrag na ulazne datoteke');
    assert.equal(
      await button('Predložak programa Word').getAttribute('aria-description'),
      'Prior report.docx',
    );
    await click('Provjeri podatke o pokretanju');
    assert.equal(await page.getByLabel('Datum izvještaja').inputValue(), '2026-11-27');
    await click('Postavke');
    await click('English');
    await click('Replay walkthrough');
    await click('Skip');
    assert.equal(await page.getByLabel('Report date').inputValue(), '2026-11-27');
    await shot(project);
    if (project === 'PIREKO') {
      await click('Back to input files');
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
      await button('Word template').filter({ hasText: 'Prior report.docx' }).waitFor();
      const separate = join(root, 'Weekly tables');
      await mkdir(separate);
      await copyFile(join(folder, workbook), join(separate, workbook));
      await app.evaluate(({ dialog }, dir) => {
        dialog.showOpenDialog = async () => ({ filePaths: [dir], canceled: false });
      }, separate);
      await click('Choose folder · Excel workbook');
      await button('Choose folder · Excel workbook').filter({ hasText: 'Weekly tables' }).waitFor();
      await shot('split-inputs');
      await button('Word template').filter({ hasText: 'Prior report.docx' }).waitFor();
      await click('Review run details');
      assert.equal(await page.getByLabel('Report date').inputValue(), '2026-11-27');
    }
    await click('Run workflow');
    await page.getByText('Files ready').waitFor();
    await shot('result');
    await click('Save');
    await page.getByText('Document saved.').waitFor();
    if (project === 'WE-KR')
      assert.notEqual(dirname(await app.evaluate(() => globalThis.suggestedPath)), root);
    const example = (await readdir(join(kit, 'Practice'))).find(
      (n) => n.includes('_' + project + '_') && n.endsWith('.docx'),
    );
    assert.deepEqual(await readFile(dest), await readFile(join(kit, 'Practice', example)));
    await click('Run setup');
    assert.equal(await page.getByLabel('Report date').inputValue(), '2026-11-27');
    await page.getByRole('list', { name: 'Input files' }).getByText('Prior report.docx').waitFor();
    await click('Back to workflows');
    console.log('Verified', project);
  }
  await app.close();
  await launch();
  await click('Run Practice - PIREKO');
  await click('Use saved folder');
  await button('Choose folder · Excel workbook').filter({ hasText: 'Weekly tables' }).waitFor();
  await button('Choose folder · Word template').filter({ hasText: 'PIREKO' }).waitFor();
  await click('Find latest files');
  await button('Word template').filter({ hasText: 'Prior report.docx' }).waitFor();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(720, 500));
  await page.waitForFunction(() => window.innerWidth <= 720);
  await shot('small');
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  );
  await click('Review run details');
  await page.getByLabel('Report date').fill('2026-11-27');
  await click('Run workflow');
  await page.getByText('Files ready').waitFor();
  await app.evaluate(({ dialog }) => {
    dialog.showSaveDialog = async (_w, opt) => {
      globalThis.suggestedPath = opt.defaultPath;
      return { canceled: true };
    };
  });
  await click('Save');
  await page.getByRole('button', { name: 'Save', exact: true }).waitFor();
  await click('Back to workflows');
  assert.equal(dirname(await app.evaluate(() => globalThis.suggestedPath)), root);
  await page.getByText('Server connected').waitFor();
  await shot('small-catalog');
  console.log('Reopened with saved folder. Compact layout verified.');
} finally {
  await app?.close();
  await rm(root, { recursive: true, force: true });
}
