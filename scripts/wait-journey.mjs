import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
export async function waitJourney(browser, scan) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 940 },
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url());
  });
  await page.addInitScript({ path: 'node_modules/axe-core/axe.min.js' });
  await page.goto(pathToFileURL('AI Inspect - Design Review.html').href);
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  const activity = page.locator('.activity');
  const body = activity.getByRole('status');
  const screens = ['Chat response', 'Preparing trial', 'Checking results'];
  const screen = (name) => page.locator('.screen-button').filter({ hasText: name }).click();
  await click('Wait');
  await checkMotion(page, click);
  assert.equal(await page.locator('.motion-controls select').count(), 0);
  for (const [index, name] of screens.entries()) {
    await screen(name);
    await click('Compact');
    await click('+1 min');
    const message = await body.innerText();
    assert.match(message, [/proposed steps/, /first test/, /selected checks/][index]);
    const header = page.locator('.app-heading');
    const before = await header.boundingBox();
    const styles = ['Lift', 'Trace', 'Fade'];
    for (const style of styles) {
      await click(style);
      assert.equal(await activity.getAttribute('data-preset'), style.toLowerCase());
      await click('+1 min');
      assert.deepEqual(await header.boundingBox(), before);
      assert.equal(await body.innerText(), message);
      assert.equal(
        await activity.evaluate((node) => node.getAnimations({ subtree: true }).length),
        0,
      );
      assert.ok(await activity.evaluate((node) => node.scrollWidth <= node.clientWidth));
      assert.equal(await activity.locator('[data-phase=past]').count(), [2, 5, 4][index]);
      assert.equal(await activity.locator('[data-phase=planned]').count(), [0, 3, 1][index]);
      await scan(page, name + ' / ' + style);
      await click('Collapse activity');
      assert.equal(await activity.getByRole('listitem').count(), 1);
      assert.equal(await body.innerText(), message);
      await click('Expand activity');
      if (index > 0) {
        assert.equal(
          await page.locator('.feedback-layout').getAttribute('data-placement'),
          'panel',
        );
        const list = activity.locator('.activity-list');
        assert.ok(await list.evaluate((node) => node.scrollHeight > node.clientHeight));
        await list.focus();
        await page.keyboard.press('Home');
        await page.waitForFunction(() => document.querySelector('.activity-list').scrollTop === 0);
      }
    }
    await click('Record choice');
    await click('+5 min');
    assert.match(await activity.getByRole('timer').innerText(), /^05:/);
    await click('Stop');
    await click('Replay simulation');
    await activity.waitFor();
    await click('Preview');
    assert.match(await activity.getByRole('timer').innerText(), /^00:/);
    await click('Done');
    assert.equal(await activity.getAttribute('data-done'), 'true');
    assert.equal(await activity.locator('[data-phase=planned]').count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Stop', exact: true }).count(), 0);
    await scan(page, name + ' complete');
    await click(['Open reply', 'Open trial setup', 'Open results'][index]);
    await page
      .locator(['.message-assistant', 'form.trial-layout', '.trial-layout'][index])
      .first()
      .waitFor();
  }
  await page.reload();
  await page.getByText('3 of 9 decisions recorded', { exact: true }).waitFor();
  await click('Hrvatski');
  for (const name of screens) {
    await screen(name);
    await click('+1 min');

    assert.equal(await activity.getAttribute('data-preset'), 'fade');
    await click('Sažmi prikaz');
    assert.equal(await activity.getByRole('listitem').count(), 1);
    await click('Proširi prikaz');
    assert.match(
      await body.innerText(),
      /Provjera koraka|Dorada automatizacije|Usporedba rezultata/,
    );
    await click('Done');
    await activity.getByText('Gotovo', { exact: true }).waitFor();
  }
  assert.deepEqual(errors, []);
  await page.close();
}

// Capture the first actual chat transition, including the two surviving rows.
async function checkMotion(page, click) {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const name of ['Lift', 'Trace', 'Fade']) {
    await click(name);
    const frames = await page.locator('.activity-list').evaluate(
      (list) =>
        new Promise((resolve) => {
          const initial = list.querySelector('[aria-current]');
          const observer = new window.MutationObserver(() => {
            if (initial === list.querySelector('[aria-current]')) return;
            observer.disconnect();
            const animations = list.getAnimations({ subtree: true }).map((animation) => ({
              name: animation.animationName,
              phase: animation.effect.target.dataset.phase,
              delay: animation.effect.getTiming().delay,
              transform: animation.effect.getKeyframes()[0].transform,
            }));
            resolve(animations);
          });
          observer.observe(list, { childList: true });
          window.setTimeout(() => {
            observer.disconnect();
            resolve([]);
          }, 4000);
        }),
    );
    if (name === 'Lift') {
      assert.equal(
        frames.filter(
          (frame) => frame.phase === 'past' && frame.transform?.startsWith('translateY'),
        ).length,
        2,
      );
      assert.ok(frames.some((frame) => frame.phase === 'current' && frame.delay >= 300));
    } else
      assert.ok(
        frames.some((frame) => frame.name === (name === 'Trace' ? 'rail-reveal' : 'rail-fade')),
      );
  }
  for (const name of ['Preparing trial', 'Checking results']) {
    await page.locator('.screen-button').filter({ hasText: name }).click();
    await click('Trace');
    assert.equal(
      await page
        .locator('.activity [data-phase=current] .activity-dot')
        .evaluate((el) => getComputedStyle(el, '::after').animationName),
      'rail-beacon',
    );
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
}
