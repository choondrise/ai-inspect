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

async function devCheck() {
  const server = await createServer({
    server: { host: '127.0.0.1', port: 0 },
    define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version) },
  });
  try {
    await server.listen();
    const page = await browser.newPage();
    await page.goto(server.resolvedUrls.local[0]);
    await page.getByRole('heading', { name: 'Workflow catalog' }).waitFor();
    await page.getByRole('button', { name: 'New workflow' }).click();
    await page.getByRole('textbox', { name: 'Message' }).waitFor();
    await page.close();
  } finally {
    await server.close();
  }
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
  await click('Compact');
  await click('Real size');
  await scan(page, 'Catalog');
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
      await scan(page, 'Save prompt');
      await page.keyboard.press('Escape');
      await role('dialog', 'Choose where to save').waitFor({ state: 'hidden' });
    }
    await catalog();
  }
  await click('New workflow');
  await click('Live trial panel');
  await click('Record choice');
  await page.getByText('3 of 3 decisions recorded', { exact: true }).waitFor();
  await scan(page, 'Side panel');
  await click('Recorded · Reopen');
  await click('Dedicated review');
  await scan(page, 'Authoring');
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
  await click('Generate and compare outputs');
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
  assert.deepEqual(errors, []);
}
try {
  await devCheck();
  await journeys();
} finally {
  await browser.close();
  if (failures.length) console.error(JSON.stringify(failures, null, 2));
}
assert.equal(failures.length, 0, 'WCAG A/AA violations');
