import { visualJourney } from './visual-journey.mjs';
import { waitJourney } from './wait-journey.mjs';
import { tourJourney } from './tour-journey.mjs';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const browser = await chromium.launch();
const failures = [];
async function scan(page, screen) {
  const violations = await page.evaluate(async () => {
    const result = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return result.violations.map((rule) => [
      rule.id,
      rule.nodes.map((node) => node.target.join(' ')),
      rule.nodes[0].failureSummary,
    ]);
  });
  if (violations.length) failures.push({ screen, violations });
  console.log('Checked', screen);
}

async function checkScopedDialog(page, dialog) {
  await dialog.waitFor();
  const app = page.locator('.app-preview');
  assert.equal(await app.locator('.window-body').evaluate((node) => node.inert), true);
  assert.equal(await dialog.evaluate((node) => node.contains(document.activeElement)), true);
  await page.keyboard.press('Shift+Tab');
  assert.equal(await dialog.evaluate((node) => node.contains(document.activeElement)), true);
  await page.keyboard.press('Tab');
  assert.equal(await dialog.evaluate((node) => node.contains(document.activeElement)), true);
  for (const scale of ['Fit', 'Real size']) {
    await page.getByRole('button', { name: scale, exact: true }).click();
    const windowBox = await app.boundingBox();
    const shade = await app.locator('.app-backdrop').boundingBox();
    const box = await dialog.boundingBox();
    assert.ok(windowBox && shade && box);
    for (const prop of ['x', 'y', 'width', 'height'])
      assert.ok(
        Math.abs(windowBox[prop] - shade[prop]) <= 3,
        'Backdrop stays inside app at ' + scale,
      );
    assert.ok(
      box.x >= shade.x &&
        box.y >= shade.y &&
        box.x + box.width <= shade.x + shade.width &&
        box.y + box.height <= shade.y + shade.height,
    );
  }
  await dialog.getByRole('button').first().focus();
}

async function devCheck() {
  const server = await createServer({
    server: { host: '127.0.0.1', port: 0 },
    define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version) },
  });
  try {
    await server.listen();
    const page = await browser.newPage();
    await page.goto(server.resolvedUrls.local[0]);
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await page.getByRole('heading', { name: 'Workflow catalog' }).waitFor();
    await page.getByRole('button', { name: 'New workflow' }).click();
    await page.getByRole('textbox', { name: 'Message' }).waitFor();
    await page.close();
  } finally {
    await server.close();
  }
}

async function checkSidebar(page, nav) {
  const divider = nav.getByRole('separator', { name: 'Resize workspace sidebar' });
  const click = (name) => nav.getByRole('button', { name, exact: true }).click();
  const width = () => nav.evaluate((node) => node.offsetWidth);
  const centers = () =>
    nav.evaluate((node) => {
      const origin = node.getBoundingClientRect();
      return Array.from(
        node.querySelectorAll('button:not(.draft-list button) svg:first-child, .status-dot'),
        (icon) => {
          const rect = icon.getBoundingClientRect();
          return [rect.x + rect.width / 2 - origin.x, rect.y + rect.height / 2 - origin.y];
        },
      );
    });
  const initial = await width();
  for (const mode of ['Fit', 'Real size']) {
    await page.getByRole('button', { name: mode, exact: true }).click();
    const open = await centers();
    assert.equal(open.length, 7);
    await click('Collapse sidebar');
    assert.deepEqual(await centers(), open, mode + ' collapsed icons stay in place');
    await click('Expand sidebar');
    assert.deepEqual(await centers(), open, mode + ' expanded icons stay in place');
    await divider.scrollIntoViewIfNeeded();
    const box = await divider.boundingBox();
    const start = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(start, y);
    await page.mouse.down();
    await page.mouse.move(start + 45, y);
    const expanded = await width();
    assert.ok(expanded > initial);
    await page.mouse.move(start + 320, y);
    assert.equal(
      await divider.getAttribute('aria-valuenow'),
      await divider.getAttribute('aria-valuemax'),
    );
    assert.ok((await width()) > expanded);
    await page.mouse.move(start - 80, y);
    await page.mouse.up();
    assert.equal(await width(), initial);
  }
  await divider.press('End');
  const max = await width();
  await divider.press('ArrowLeft');
  const adjusted = await width();
  assert.ok(adjusted < max && adjusted > initial);
  await divider.press('ArrowRight');
  assert.equal(await width(), max);
  await divider.press('Enter');
  assert.ok((await width()) < initial);
  await click('Authoring');
  await page.getByRole('textbox', { name: 'Message' }).waitFor();
  await scan(page, 'Collapsed workspace');
  await click('Workflows');
  await click('Expand sidebar');
  assert.equal(await width(), max);
  await click('Collapse sidebar');
  await click('History');
  assert.equal(await width(), max);
  assert.equal(await nav.getByText('Drafts', { exact: true }).count(), 0);
  assert.equal(await nav.locator('.sidebar-heading .lucide-menu').count(), 1);
  await click('History');
  await divider.press('Home');
  assert.equal(await width(), initial);
}

async function journeys() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route(/^https?:/, (route) => {
    errors.push('Unexpected request');
    return route.abort();
  });
  await page.addInitScript(() =>
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined }),
  );
  await page.addInitScript({ path: 'node_modules/axe-core/axe.min.js' });
  await page.goto(pathToFileURL('AI Inspect - Design Review.html').href);
  const role = (type, name) => page.getByRole(type, { name, exact: true });
  const click = (name) => role('button', name).click();
  const nav = page.getByRole('navigation', { name: 'AI Inspect workspace' });
  const catalog = () => nav.getByRole('button', { name: 'Workflows' }).click();
  await click('Run');
  await click('Compact');
  await click('Real size');
  await scan(page, 'Catalog');
  await checkSidebar(page, nav);
  for (const [index, name] of [
    'Workflow catalog',
    'Run setup',
    'Run setup',
    'Report result',
    'Authoring chat',
    'Trial & publication',
    'Run setup',
  ].entries()) {
    await role('tab', 'Business rules').click();
    if (index === 0) await scan(page, 'Business rules');
    await page
      .getByRole('row')
      .filter({ hasText: 'BR-0' + (index + 1) })
      .getByRole('button', { name })
      .click();
    await page.getByRole('heading', { name, level: 1, exact: true }).waitFor();
  }
  await role('tab', 'Questions').click();
  await scan(page, 'Questions');
  await role('tab', 'Designs').click();
  await click('Run');
  await click('Compact tiles');
  await click('Record choice');
  await click('Refresh workflows');
  await role('button', 'Run Daily handover note').waitFor();
  for (const name of [
    'Daily handover note',
    'Site notes register',
    'Site notes review pack',
    'Inspection review pack',
    'Site documentation batch',
    'Weekly inspection report',
  ]) {
    await click('Run ' + name);
    await click('Choose files');
    for (const field of await page.getByRole('combobox').all()) {
      const count = await field.getByRole('option').count();
      for (let index = 1; index < count; index++) await field.selectOption({ index });
    }
    if (name === 'Daily handover note') {
      await click('Guided steps');
      await click('Record choice');
      await scan(page, 'Guided inputs');
    }
    await click('Review run details');
    await page.getByLabel('Report date').fill('2028-02-29');
    await click('Run workflow');
    await page.getByText('Files ready', { exact: true }).waitFor();
    if (name === 'Daily handover note') {
      await scan(page, 'Ready');
      await click('Save Daily handover note.txt');
      await checkScopedDialog(page, role('dialog', 'Choose where to save'));
      await scan(page, 'Save prompt');
      await page.keyboard.press('Escape');
      await role('dialog', 'Choose where to save').waitFor({ state: 'hidden' });
      assert.equal(
        await role('button', 'Save Daily handover note.txt').evaluate(
          (node) => node === document.activeElement,
        ),
        true,
      );
    }
    await catalog();
  }
  await click('Edit Daily handover note');
  const dialog = role('dialog', 'Edit workflow');
  await checkScopedDialog(page, dialog);
  await page.keyboard.press('Escape');
  assert.equal(
    await role('button', 'Edit Daily handover note').evaluate(
      (node) => node === document.activeElement,
    ),
    true,
  );
  await click('Edit Daily handover note');
  const nameInput = dialog.getByLabel('Name', { exact: true });
  await nameInput.fill(' ');
  await dialog.getByLabel('Description').fill('');
  await click('Save changes');
  await dialog.getByRole('alert').waitFor();
  assert.equal(await dialog.locator('[aria-invalid=true]').count(), 2);
  await nameInput.fill('Daily summary');
  await dialog.getByLabel('Description').fill('Review the daily notes.');
  const iconGroup = dialog.getByRole('group', { name: 'Icon', exact: true });
  const palette = dialog.getByRole('group', { name: 'Icon color', exact: true });
  const radio = (name) => dialog.getByRole('radio', { name, exact: true });
  const colors = ['Blue', 'Red', 'Green', 'Yellow', 'Orange', 'Purple'];
  for (const name of ['Document', 'Layers', 'Spreadsheet', 'Checklist', 'Folder', 'Images']) {
    await radio(name).check();
    assert.equal(await palette.locator('[data-icon="' + name + '"] svg').count(), 6);
  }
  await radio('Spreadsheet').check();
  await page.keyboard.press('ArrowRight');
  assert.equal(await radio('Checklist').isChecked(), true);
  await page.keyboard.press('ArrowLeft');
  const backgrounds = new Set();
  for (const name of colors) {
    await radio(name).check();
    assert.equal(await iconGroup.locator('[data-color="' + name + '"] svg').count(), 6);
    backgrounds.add(
      await palette
        .locator('[data-color="' + name + '"]')
        .evaluate((node) => getComputedStyle(node).backgroundColor),
    );
  }
  assert.deepEqual(
    [...backgrounds],
    [
      'rgb(230, 239, 255)',
      'rgb(255, 237, 240)',
      'rgb(231, 245, 235)',
      'rgb(255, 243, 189)',
      'rgb(255, 240, 227)',
      'rgb(240, 229, 255)',
    ],
  );
  assert.equal(await dialog.locator('[aria-invalid=true]').count(), 0);
  await scan(page, 'Workflow editor');
  await click('Save changes');
  const card = page.locator('.workflow').filter({ hasText: 'Daily summary' });
  await card.locator('[data-icon="Spreadsheet"][data-color="Purple"]').waitFor();
  await card.getByText('Review the daily notes.').waitFor();
  await click('Edit Daily summary');
  assert.equal(await radio('Spreadsheet').isChecked(), true);
  assert.equal(await radio('Purple').isChecked(), true);
  await nameInput.fill('Discard me');
  await click('Delete workflow');
  const confirmation = role('dialog', 'Delete workflow?');
  await confirmation.getByText('“Daily summary”', { exact: true }).waitFor();
  assert.equal(
    await role('button', 'Cancel').evaluate((node) => node === document.activeElement),
    true,
  );
  await scan(page, 'Delete workflow');
  await page.keyboard.press('Escape');
  assert.equal(await nameInput.inputValue(), 'Discard me');
  await click('Cancel');
  await click('Run Daily summary');
  await role('heading', 'Daily summary').waitFor();
  await catalog();
  await click('Edit Daily summary');
  await click('Delete workflow');
  await click('Delete');
  await card.waitFor({ state: 'detached' });
  await click('Refresh workflows');
  await page.getByText('Workflows are up to date.').waitFor();
  assert.equal(await role('button', 'Run Daily handover note').count(), 0);
  assert.equal(await role('button', 'Run Daily summary').count(), 0);
  await role('button', 'Run Weekly inspection report').waitFor();
  await click('New workflow');
  const message = role('textbox', 'Message');
  await message.fill('First draft');
  await page
    .locator('.composer input[type=file]')
    .setInputFiles({ name: 'Draft.txt', mimeType: 'text/plain', buffer: Buffer.from('Example') });
  await click('New chat');
  assert.equal(await message.inputValue(), '');
  const history = role('button', 'History');
  for (const expanded of [false, true]) {
    if (expanded) await history.click();
    assert.equal(await history.getAttribute('aria-expanded'), String(expanded));
    const gap = await history.evaluate((node) => {
      const style = getComputedStyle(node);
      return (
        node.getBoundingClientRect().right -
        node.lastElementChild.getBoundingClientRect().right -
        parseFloat(style.paddingRight) -
        parseFloat(style.borderRightWidth)
      );
    });
    assert.ok(Math.abs(gap) < 1, 'History chevron is aligned to the right');
  }
  await click('Manage First draft');
  const title = page.getByLabel('Draft name');
  await title.fill(' ');
  await click('Save changes');
  await page.getByText('Enter a draft name.').waitFor();
  await title.fill('Unsent notes');
  await scan(page, 'Draft name');
  await click('Save changes');
  await message.fill('Other workflow');
  await click('Send');
  await role('button', 'Stop').waitFor();
  await click('Unsent notes');
  assert.equal(await message.inputValue(), 'First draft');
  await role('button', 'Remove Draft.txt').waitFor();
  await scan(page, 'Draft history');
  await click('Other workflow');
  await click('Set up trial');
  await click('Unsent notes');
  assert.equal(await role('button', 'Set up trial').isDisabled(), true);
  await click('Other workflow');
  await page
    .locator('.author-heading')
    .getByRole('button', { name: /View trial progress|Set up trial/ })
    .click();
  await role('form', 'Trial setup').waitFor();
  await page
    .getByLabel('Trial input files')
    .setInputFiles({ name: 'Keep.txt', mimeType: 'text/plain', buffer: Buffer.from('Keep') });
  await click('Use examples for unmatched outputs');
  await click('Unsent notes');
  await click('Other workflow');
  await click('Set up trial');
  await role('button', 'Remove Keep.txt').waitFor();
  assert.equal(await role('button', 'Use examples for unmatched outputs').isDisabled(), true);
  await click('Manage Other workflow');
  await click('Delete draft');
  await click('Cancel');
  await click('Manage Other workflow');
  await click('Delete draft');
  await role('dialog', 'Delete draft?').getByRole('button', { name: 'Delete draft' }).click();
  await message.waitFor();
  assert.equal(await role('button', 'Other workflow').count(), 0);
  await nav.getByRole('button', { name: /^Build a weekly/ }).click();
  await click('History');
  await click('Live trial panel');
  await click('Record choice');
  await page.getByText('3 of 9 decisions recorded', { exact: true }).waitFor();
  await scan(page, 'Side panel');
  await click('Recorded · Reopen');
  await click('Dedicated review');
  await scan(page, 'Authoring');
  const flag = role('button', 'Report response').last();
  await flag.click();
  const report = role('dialog', 'Report response');
  assert.deepEqual(
    await report
      .getByRole('textbox')
      .evaluateAll((fields) => fields.map((field) => [field.readOnly, field.value])),
    [
      [true, 'support@example.invalid'],
      [true, 'AI Inspect · Inappropriate AI content'],
    ],
  );
  assert.equal(await report.locator('a,form,textarea,[type=file]').count(), 0);
  await scan(page, 'Report response');
  await page.keyboard.press('Escape');
  assert.equal(await flag.evaluate((node) => document.activeElement === node), true);
  await click('Set up trial');
  await role('form', 'Trial setup').waitFor();
  await click('Generate and compare outputs');
  await page.getByText('Choose at least one test file.').waitFor();
  await scan(page, 'Trial errors');
  await page.getByLabel('Trial input files').setInputFiles({
    name: 'Trial.xlsx',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('Synthetic'),
  });
  await page.getByRole('combobox').selectOption('assistant');
  await click('Generate and compare outputs');
  await role('heading', 'Review trial').waitFor();
  await scan(page, 'Trial review');
  await click('Approve and publish workflow');
  await click('History');
  await role('button', 'Unsent notes').waitFor();
  assert.equal(await nav.getByRole('button', { name: /^Build a weekly/ }).count(), 0);
  await click('History');
  await click('Save trial output');
  await page.getByText('Trial - Inspection report - 2026-11-27.docx', { exact: true }).waitFor();
  await click('Close');
  await click('View workflow catalog');
  await click('Run Progress review report');
  await click('Review run details');
  await click('Run workflow');
  await page.getByText('Files ready', { exact: true }).waitFor();
  assert.equal(
    await page.getByRole('list', { name: 'Output files' }).getByRole('listitem').count(),
    1,
  );
  await catalog();
  await click('New workflow');
  await click('Use an example prompt');
  await click('Send');
  await click('Set up trial');
  await role('form', 'Trial setup').waitFor();
  await page.getByLabel('Trial input files').setInputFiles({
    name: 'Second.xlsx',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('Synthetic'),
  });
  await click('Use examples for unmatched outputs');
  await click('Add test case');
  assert.equal(await role('button', 'Case 2').getAttribute('aria-pressed'), 'true');
  await click('Case 1');
  await click('Run all cases');
  await page.getByText('Choose at least one test file.').waitFor();
  assert.equal(await role('button', 'Case 2').getAttribute('aria-pressed'), 'true');
  await page.getByLabel('Trial input files').setInputFiles({
    name: 'Third.xlsx',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('Another synthetic input'),
  });
  await click('Use examples for unmatched outputs');
  await click('Add test case');
  await click('Remove case');
  await click('Case 1');
  await role('button', 'Remove Second.xlsx').waitFor();
  assert.equal(await role('button', 'Remove Third.xlsx').count(), 0);
  await scan(page, 'Multiple test cases');
  await click('Run all cases');
  await page.getByText('2 of 2 cases passed', { exact: true }).waitFor();
  await click('Case 2');
  await page.getByText('Third.xlsx', { exact: true }).waitFor();
  await scan(page, 'Review multiple cases');
  await click('Approve and publish workflow');
  await click('View workflow catalog');
  await click('Run Progress review report');
  await click('Review run details');
  await click('Run workflow');
  await page.getByText('Files ready', { exact: true }).waitFor();
  assert.equal(
    await page.getByRole('list', { name: 'Output files' }).getByRole('listitem').count(),
    2,
  );
  await catalog();
  await click('Edit Progress review report');
  await click('Delete workflow');
  await click('Delete');
  await role('button', 'Run Weekly inspection report').waitFor();
  assert.equal(await role('button', 'Run Progress review report').count(), 0);
  assert.deepEqual(errors, []);
}
try {
  await devCheck();
  await visualJourney(browser, scan);
  await waitJourney(browser, scan);
  await tourJourney(browser, scan);
  await journeys();
} finally {
  await browser.close();
  if (failures.length) console.error(JSON.stringify(failures, null, 2));
}
assert.equal(failures.length, 0, 'WCAG A/AA violations');
