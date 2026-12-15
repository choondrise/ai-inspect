import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.route(/^https?:/, (route) => {
    errors.push('Unexpected request');
    return route.abort();
  });
  await page.addInitScript({ path: 'node_modules/axe-core/axe.min.js' });
  for (const asset of ['logo.png', 'site.css'])
    assert.ok((await stat('dist/site/' + asset)).size < 32768);
  for (const file of ['index.html', 'privacy.html', 'hr.html', 'privatnost.html']) {
    assert.ok((await stat('dist/site/' + file)).size < 32768);
    await page.goto(pathToFileURL('dist/site/' + file).href);
    const header = page.getByRole('navigation');
    assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1);
    assert.equal(await header.getByRole('link').count(), 3);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    assert.ok(await page.getByRole('main').evaluate((el) => el === document.activeElement));
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const result = await page.evaluate(async () => {
        const { violations } = await window.axe.run(document, {
          // Read the already rendered page. Re-fetching CSS from disk violates its offline CSP.
          preload: false,
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
          },
        });
        return {
          overflowing: document.documentElement.scrollWidth > window.innerWidth,
          styled: getComputedStyle(document.querySelector('nav')).display === 'flex',
          imageLoaded: document.images[0].naturalWidth > 0,
          violations: violations.map((v) => [v.id, v.nodes[0].failureSummary]),
        };
      });
      assert.deepEqual(
        result,
        { overflowing: false, styled: true, imageLoaded: true, violations: [] },
        file + ' ' + width + ' ' + JSON.stringify(result),
      );
    }
    const switcher = header.locator('a[hreflang]');
    const language = await switcher.getAttribute('hreflang');
    await switcher.click();
    assert.equal(await page.locator('html').getAttribute('lang'), language);
    await header.locator('a[hreflang]').click();
    assert.equal(page.url(), pathToFileURL('dist/site/' + file).href);
    await header.locator('a:not([hreflang],[aria-current])').click();
    assert.notEqual(page.url(), pathToFileURL('dist/site/' + file).href);
  }
  assert.deepEqual(errors, []);
  console.log(
    'Verified support and privacy navigation, keyboard access, asset budgets and axe in English and Croatian at three widths.',
  );
} finally {
  await browser.close();
}
