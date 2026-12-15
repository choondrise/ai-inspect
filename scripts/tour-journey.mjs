import { walkthroughHr } from '../src/features/workflows/walkthroughHr.ts';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { walkthrough } from '../src/features/workflows/walkthrough.ts';

export async function tourJourney(browser, scan) {
  assert.doesNotMatch(walkthrough[13].body, /images/i);
  assert.deepEqual(
    walkthrough.slice(35, 38).map((step) => step.target),
    ['[data-tour="server"]', '[data-tour="account"]', '[data-tour="language"]'],
  );
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url());
  });
  await page.addInitScript({ path: 'node_modules/axe-core/axe.min.js' });
  await page.goto(pathToFileURL('AI Inspect - Design Review.html').href);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const click = (name) => button(name).click();
  const app = page.locator('.app-preview');
  const dialog = app.getByRole('dialog');
  assert.equal(await app.locator('footer').count(), 0);
  await scan(page, 'Welcome');
  await click('Expand preview');
  assert.ok((await app.boundingBox()).width > 1400);
  await click('Return to review');
  await click('Hrvatski');
  assert.equal(await app.locator('.review-welcome').getAttribute('lang'), 'hr');
  await click('Pomoć i privatnost');
  await dialog.getByRole('heading', { name: 'Kako se koriste vaši podaci' }).waitFor();
  assert.equal(await app.locator('.review-welcome').evaluate((node) => node.inert), true);
  await page.keyboard.press('Escape');
  await click('Poveži se s probnim poslužiteljem');
  await dialog.getByRole('heading', { name: walkthroughHr[walkthrough[0].title].title }).waitFor();
  await click('Dalje');
  await click('Natrag');
  await click('Preskoči');
  await click('Postavke');
  await click('English');
  await click('Start');
  await click('Centered');
  await click('Record choice');
  await click('Issue');
  await click('Connect to demo server');
  await click('Retry connection');
  await dialog.waitFor();
  await click('Dark card');
  await click('Record choice');
  await scan(page, 'Dark tour');
  await click('Next');
  await click('Back');
  await click('Skip');
  await click('Settings');
  await click('Rows');
  await click('Record choice');
  await click('Check connection');
  await page.getByText(/Connection verified/).waitFor();
  await click('Check account');
  await click('Simulate sign-in');
  await page.getByText('Signed in', { exact: true }).waitFor();
  await scan(page, 'Settings');
  await click('Help and privacy');
  await dialog.getByText('Preview only. These addresses are examples.').waitFor();
  assert.equal(await dialog.getByLabel('Developer email').inputValue(), 'support@example.invalid');
  assert.equal(
    await dialog.getByLabel(/Privacy policy/).inputValue(),
    'https://example.invalid/privacy',
  );
  await scan(page, 'Help and privacy');
  await click('Close');
  assert.match(await app.innerText(), /Powered by "Code Inspect" Intelligence/);
  await click('Replay walkthrough');
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  await button('New workflow').waitFor();
  await click('Start');
  await click('Connect to demo server');
  await click('Retry connection');
  await button('New workflow').waitFor();
  await click('Example');
  await page.locator('.screen-button').filter({ hasText: 'App settings' }).click();
  await click('Cards');
  await click('Replay walkthrough');
  await click('Light card');
  await scan(page, 'Light tour');
  for (const [preset, mode, hr] of [
    ['Laptop', 'Fit'],
    ['Compact', 'Fit'],
    ['Desktop', 'Real size'],
    ['Compact', 'Fit', true],
    ['Laptop', 'Fit', true],
  ]) {
    if (hr) {
      await click(preset === 'Compact' ? 'Settings' : 'Postavke');
      await click('Hrvatski');
      await click('Rows');
      await click('Ponovno pokreni vodič');
    } else if (preset !== 'Laptop') {
      await click('Settings');
      await click('Replay walkthrough');
    }
    await click(preset);
    await click(mode);
    if (preset === 'Compact') await click('Dark card');
    for (const [index, step] of walkthrough.entries()) {
      const copy = hr ? walkthroughHr[step.title] : step;
      await dialog.getByRole('heading', { name: copy.title, exact: true }).waitFor();
      assert.equal(await dialog.locator('p').textContent(), copy.body);
      assert.equal(await dialog.getAttribute('lang'), hr ? 'hr' : 'en');
      const geometry = await app.evaluate(async (root, selector) => {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const box = (s) => root.querySelector(s).getBoundingClientRect();
        const target = box(selector);
        const ring = box('.tour-focus'),
          card = box('.tour-card'),
          skip = box('.tour-skip');
        const stage = root.closest('.preview-scroll').getBoundingClientRect();
        const within = (rect) =>
          rect.left >= stage.left - 1 &&
          rect.top >= stage.top - 1 &&
          rect.bottom <= stage.bottom + 1 &&
          rect.right <= stage.right + 1;
        const overlaps = (a, b) =>
          a.top < b.bottom && a.bottom > b.top && a.left < b.right && a.right > b.left;
        return {
          aligned:
            target.width > 0 &&
            target.height > 0 &&
            Math.abs(target.x + target.width / 2 - ring.x - ring.width / 2) < 2 &&
            Math.abs(target.y + target.height / 2 - ring.y - ring.height / 2) < 2,
          visible: within(skip) && within(card) && overlaps(target, stage),
          separate: !overlaps(skip, card) && !overlaps(card, target),
        };
      }, step.target);
      if ([12, 31, 34].includes(index + 1)) {
        const bounds = await app.evaluate((root, selector) => {
          const target = root.querySelector(selector);
          const rect = target.getBoundingClientRect();
          const footer = target.closest('.trial-footer');
          if (footer) {
            const panel = footer.closest('.app-main-trial');
            if (
              Math.abs(
                footer.getBoundingClientRect().bottom - panel.getBoundingClientRect().bottom,
              ) > 2
            )
              return false;
          }
          const buttons = Array.from(
            target.matches('button')
              ? [target]
              : target.closest('.trial-footer').querySelectorAll('button'),
            (button) => button.getBoundingClientRect(),
          );
          return ['left', 'top', 'right', 'bottom'].every((edge) => {
            const limit = edge === 'left' || edge === 'top' ? Math.min : Math.max;
            return Math.abs(rect[edge] - limit(...buttons.map((button) => button[edge]))) < 1;
          });
        }, step.target);
        assert.ok(bounds, step.title + ' should only highlight the action buttons');
      }
      assert.ok(
        geometry.aligned && geometry.visible && geometry.separate,
        preset + ' ' + step.title + ' ' + JSON.stringify(geometry),
      );
      await click(
        index === walkthrough.length - 1 ? (hr ? 'Završi' : 'Finish') : hr ? 'Dalje' : 'Next',
      );
    }
    await button(hr ? 'Novi postupak' : 'New workflow').waitFor();
    console.log(
      'Checked',
      hr ? 'Croatian' : 'English',
      preset,
      mode,
      walkthrough.length,
      'walkthrough steps',
    );
  }
  assert.deepEqual(errors, []);
  await page.close();
}
