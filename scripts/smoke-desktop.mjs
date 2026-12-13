import { _electron as electron } from 'playwright';
import assert from 'node:assert/strict';
import axe from 'axe-core';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const root = await mkdtemp(join(tmpdir(), 'inspect-smoke-'));
let app;
try {
  app = await electron.launch({
    // Xvfb has no hardware compositor or window manager. Keep frame-based input checks active.
    args: [
      ...(process.platform === 'linux'
        ? [
            '--disable-gpu',
            '--disable-renderer-backgrounding',
            '--disable-backgrounding-occluded-windows',
          ]
        : []),
      '--lang=en-US',
      '--user-data-dir=' + root,
      '.',
    ],
    timeout: 15000,
  });
  const page = await app.firstWindow({ timeout: 10000 });
  page.setDefaultTimeout(5000);
  await page.getByText('Welcome to AI Inspect').waitFor();
  await page.bringToFront();
  await page.waitForFunction(() => document.visibilityState === 'visible');
  const sidebar = page.getByRole('navigation', { name: 'AI Inspect workspace' });
  await sidebar.getByText('Not configured').waitFor();
  assert.equal(await page.locator('.desktop > header').count(), 0);
  assert.match(await page.locator('.app-footer').innerText(), /AI Inspect · v\d+/);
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
  await page.getByRole('button', { name: 'Hrvatski' }).press('Enter');
  await page.waitForFunction(() => document.documentElement.lang === 'hr');
  const hrvatski = page.getByRole('navigation', { name: 'Radni prostor AI Inspect' });
  await hrvatski.getByRole('button', { name: 'Postupci' }).waitFor();
  await hrvatski.getByText('Nije postavljeno').waitFor();
  await page.getByRole('heading', { name: 'Dobro došli u AI Inspect' }).waitFor();
  await page
    .getByText('Odaberite instalacijsku datoteku koju ste dobili od administratora.')
    .waitFor();
  await app.evaluate(({ dialog }) => {
    dialog.showOpenDialog = async (_window, options) => {
      dialog.showOpenDialog.lastTitle = options.title;
      return { canceled: true, filePaths: [] };
    };
  });
  const configure = page.getByRole('button', { name: 'Postavi vezu' });
  await configure.click();
  await hrvatski.getByText('Nije postavljeno').waitFor();
  await page
    .getByText('Odaberite instalacijsku datoteku koju ste dobili od administratora.')
    .waitFor();
  assert.equal(
    await app.evaluate(({ dialog }) => dialog.showOpenDialog.lastTitle),
    'Odaberite pouzdane postavke instalacije',
  );
  await page.evaluate(axe.source);
  const violations = await page.evaluate(async () =>
    (
      await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      })
    ).violations.map((rule) => [rule.id, rule.nodes.map((node) => node.target)]),
  );
  assert.deepEqual(violations, []);
  await assert.rejects(
    page.evaluate(() => window.inspect.language({ locale: 'fr' })),
    /Invalid desktop request/,
  );
  await page.getByRole('button', { name: 'English' }).click();
  await page.waitForFunction(() => document.documentElement.lang === 'en');
  await sidebar.getByText('Not configured').waitFor();
  assert.equal(page.url(), 'app://inspect/index.html');
  assert.deepEqual(
    await page.evaluate(() => [
      typeof window.require,
      typeof window.process,
      typeof window.inspect.catalog,
    ]),
    ['undefined', 'undefined', 'function'],
  );
  assert.equal(await page.evaluate(() => window.open('https://example.invalid') === null), true);
  assert.equal(
    await page.evaluate(() =>
      window.inspect.run({ date: 'bad' }).then(
        () => false,
        () => true,
      ),
    ),
    true,
  );
  await sidebar.getByRole('button', { name: 'Settings' }).click();
  const languages = page.getByRole('group', { name: 'Language' });
  assert.equal(await languages.locator('svg.language-flag').count(), 2);
  assert.equal(
    await languages.getByRole('button', { name: 'English' }).getAttribute('aria-pressed'),
    'true',
  );
  await languages.getByRole('button', { name: 'Hrvatski' }).click();
  await page.getByRole('heading', { name: 'Postavke' }).waitFor();
  await page.getByRole('group', { name: 'Jezik' }).getByRole('button', { name: 'English' }).click();
  await page.getByText('Connect your server first.').waitFor();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByText('Welcome to AI Inspect').waitFor();
  assert.equal(app.windows().length, 1);
  console.log('Desktop launch, restricted bridge, navigation, onboarding and settings passed.');
} finally {
  await app?.close();
  await rm(root, { recursive: true, force: true });
}
