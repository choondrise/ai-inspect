import { _electron as electron } from 'playwright';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const root = await mkdtemp(join(tmpdir(), 'inspect-smoke-'));
let app;
try {
  app = await electron.launch({ args: ['--user-data-dir=' + root, '.'], timeout: 15000 });
  const page = await app.firstWindow({ timeout: 10000 });
  page.setDefaultTimeout(5000);
  await page.getByText('Connection unavailable').waitFor();
  const sidebar = page.getByRole('navigation', { name: 'AI Inspect workspace' });
  await sidebar.getByText('Server unavailable').waitFor();
  assert.equal(await page.locator('.desktop > header').count(), 0);
  assert.match(await page.locator('.app-footer').innerText(), /AI Inspect · v\d+/);
  const splitter = sidebar.getByRole('separator');
  await splitter.press('End');
  assert.equal(await splitter.getAttribute('aria-valuenow'), '19');
  await splitter.press('Enter');
  await sidebar.getByRole('button', { name: 'Expand sidebar' }).click();
  assert.equal(await splitter.getAttribute('aria-valuenow'), '19');
  await splitter.press('Home');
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
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.getByText('Connection unavailable').waitFor();
  assert.equal(app.windows().length, 1);
  console.log('Desktop launch, restricted bridge, navigation policy and offline retry passed.');
} finally {
  await app?.close();
  await rm(root, { recursive: true, force: true });
}
