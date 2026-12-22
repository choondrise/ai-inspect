import { visualDesktopSmoke } from './visual-desktop-smoke.mjs';
import { _electron as electron } from 'playwright';
import assert from 'node:assert/strict';
import axe from 'axe-core';
import { realpath, stat } from 'node:fs/promises';
import { withWelcomeProfile } from './welcome.mjs';

const root = await withWelcomeProfile(async (args, profile) => {
  const app = await electron.launch({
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
      ...args,
    ],
    timeout: 15000,
  });
  try {
    const actual = await app.evaluate(({ app }) => app.getPath('userData'));
    assert.equal(await realpath(actual), await realpath(profile));
    await checkWindow(app);
    await visualDesktopSmoke(app, await app.firstWindow());
  } finally {
    await app.close();
  }
});
await assert.rejects(stat(root), { code: 'ENOENT' });

async function checkWindow(app) {
  const page = await app.firstWindow({ timeout: 10000 });
  page.setDefaultTimeout(5000);
  await page.getByText('Welcome to AI Inspect').waitFor();
  await page.bringToFront();
  await page.waitForFunction(() => document.visibilityState === 'visible');
  assert.equal(await page.locator('.app-nav,.app-footer,.window-title').count(), 0);
  await page.locator('.welcome-panel[data-layout="split"]').waitFor();
  await page.getByRole('button', { name: 'Hrvatski' }).press('Enter');
  await page.waitForFunction(() => document.documentElement.lang === 'hr');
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
  const help = page.getByRole('button', { name: 'Pomoć i privatnost' });
  await help.click();
  const support = page.getByRole('dialog', { name: 'Pomoć i privatnost' });
  await support.getByRole('heading', { name: 'Kako se koriste vaši podaci' }).waitFor();
  if (process.env.AI_INSPECT_SUPPORT_EMAIL) {
    assert.equal(
      await support.getByLabel('E-adresa autora aplikacije').inputValue(),
      process.env.AI_INSPECT_SUPPORT_EMAIL,
    );
    assert.equal(
      await support.getByLabel(/Pravila privatnosti/).inputValue(),
      process.env.AI_INSPECT_PRIVACY_URL,
    );
  } else {
    await support.getByText(/U ovoj inačici/).waitFor();
  }
  await page.keyboard.press('Escape');
  assert.equal(await help.evaluate((node) => document.activeElement === node), true);
  const configure = page.getByRole('button', { name: 'Postavi vezu' });
  await configure.click();
  await configure.waitFor();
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

  const languages = page.getByRole('group', { name: 'Language' });
  assert.equal(await languages.locator('svg.language-flag').count(), 2);
  assert.equal(
    await languages.getByRole('button', { name: 'English' }).getAttribute('aria-pressed'),
    'true',
  );
  await languages.getByRole('button', { name: 'Hrvatski' }).click();

  await page.getByRole('group', { name: 'Jezik' }).getByRole('button', { name: 'English' }).click();

  await page.getByText('Welcome to AI Inspect').waitFor();
  assert.equal(app.windows().length, 1);
  console.log('Desktop launch, restricted bridge, navigation, onboarding and settings passed.');
}
