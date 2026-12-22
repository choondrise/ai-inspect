import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { crc32 } from 'node:zlib';
import { chromium } from 'playwright';

const artifact = resolve('AI Inspect - Design Review.html');
const dataset = new URL('../tests/golden/review-cases.json', import.meta.url);
const cases = JSON.parse(await readFile(dataset, 'utf8'));
const artifactSha256 = createHash('sha256')
  .update(await readFile(artifact))
  .digest('hex');
const brandLogo = await readFile(
  new URL('../assets/branding/ai-inspect-logo.png', import.meta.url),
);

function controls(page) {
  return {
    button: (name) => page.getByRole('button', { name, exact: true }),
    text: (name) => page.getByText(name, { exact: true }).waitFor(),
    heading: (name) => page.getByRole('heading', { name, exact: true }).waitFor(),
    field: (name) => page.getByLabel(name, { exact: true }),
    tab: (name) => page.getByRole('tab', { name, exact: true }),
  };
}

function luminance(color) {
  const rgb = color.match(/\d+/g).map(Number);
  const linear = rgb.map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

async function submitReport(page, date) {
  const { button, field } = controls(page);
  assert.equal(await page.locator('.setup-form input[type="checkbox"]').count(), 0);
  await field('Report date').fill(date);
  await button('Run workflow').click();
}

async function downloadResult(page, expectedName) {
  const { button } = controls(page);
  const save = button(`Save ${expectedName}`);
  await page
    .getByRole('list', { name: 'Output files' })
    .getByRole('heading', { name: expectedName, exact: true })
    .waitFor();
  assert.equal(await page.locator('.result-panel input[type="checkbox"]').count(), 0);
  assert.equal(await save.isEnabled(), true, 'A ready output can be saved directly');
  return downloadFromFallback(page, save, expectedName);
}

async function downloadFromFallback(page, action, expectedName) {
  let started = false;
  const recordStart = () => {
    started = true;
  };
  page.once('download', recordStart);
  await action.click();
  const dialog = page.getByRole('dialog', { name: 'Choose where to save' });
  await dialog.getByText(expectedName, { exact: true }).waitFor();
  assert.equal(started, false, 'Opening the save prompt must not download automatically');
  const next = page.waitForEvent('download');
  await dialog.getByRole('link', { name: 'Download file' }).click();
  const download = await next;
  assert.equal(download.suggestedFilename(), expectedName);
  const bytes = await readFile(await download.path());
  await dialog.getByRole('button', { name: 'Close' }).click();
  await dialog.waitFor({ state: 'hidden' });
  return bytes;
}

async function checkAssistantFile(page, files, { name, kind, color }) {
  const row = files.getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) });
  const filename = row.getByText(name, { exact: true });
  const fileIcon = row.locator(`[data-file-kind="${kind}"]`);
  assert.equal(await fileIcon.evaluate((element) => getComputedStyle(element).color), color);
  const download = row.getByRole('button', { name: `Download ${name}`, exact: true });
  assert.equal(await download.getAttribute('title'), `Download ${name}`);
  assert.equal(await download.locator('svg').isVisible(), true);
  const [label, action] = await Promise.all([filename.boundingBox(), download.boundingBox()]);
  assert.ok(label && action && action.x >= label.x + label.width, 'Download is right of the file');
  assert.ok(
    await download.evaluate((element) => element.offsetWidth >= 24 && element.offsetHeight >= 24),
  );

  let downloaded = false;
  const markDownload = () => {
    downloaded = true;
  };
  page.once('download', markDownload);
  await filename.click();
  await fileIcon.click();
  page.off('download', markDownload);
  assert.equal(downloaded, false);
  assert.equal(await page.getByRole('dialog', { name: 'Choose where to save' }).count(), 0);
  return download;
}

function readStoredZip(bytes) {
  const contents = new Map();
  const end = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(end), 0x06054b50, 'ZIP directory footer');
  const records = bytes.readUInt16LE(end + 10);
  let position = bytes.readUInt32LE(end + 16);
  for (let entry = 0; entry < records; entry++) {
    assert.equal(bytes.readUInt32LE(position), 0x02014b50, 'ZIP directory entry');
    const nameSize = bytes.readUInt16LE(position + 28);
    const name = bytes.toString('utf8', position + 46, position + 46 + nameSize);
    const offset = bytes.readUInt32LE(position + 42);
    assert.equal(bytes.readUInt32LE(offset), 0x04034b50, 'ZIP member header');
    assert.equal(bytes.readUInt16LE(offset + 8), 0, 'Fixture member is stored uncompressed');
    const size = bytes.readUInt32LE(position + 24);
    const data = offset + 30 + bytes.readUInt16LE(offset + 26) + bytes.readUInt16LE(offset + 28);
    const member = bytes.subarray(data, data + size);
    assert.equal(crc32(member), bytes.readUInt32LE(position + 16), `Valid checksum for ${name}`);
    assert.equal(contents.has(name), false, `Unique archive member ${name}`);
    contents.set(name, member);
    position +=
      46 + nameSize + bytes.readUInt16LE(position + 30) + bytes.readUInt16LE(position + 32);
  }
  return contents;
}

function readStoredZipEntry(bytes, expectedName) {
  const entry = readStoredZip(bytes).get(expectedName);
  assert.ok(entry, `Missing archive member: ${expectedName}`);
  return entry.toString();
}

async function downloadZip(page, expectedName) {
  return readStoredZip(
    await downloadFromFallback(page, controls(page).button('Save all'), expectedName),
  );
}

async function example(page, { inputs, expected }) {
  const { button, field, heading, tab, text } = controls(page);

  await heading('Workflow catalog');
  const expectedLogoUrl = `data:image/png;base64,${brandLogo.toString('base64')}`;
  const logos = page.locator('img.brand-logo');
  assert.equal(await logos.count(), 2);
  for (const logo of await logos.all()) {
    await logo.evaluate((image) => image.decode());
    assert.ok(
      (await logo.getAttribute('src')) === expectedLogoUrl,
      'Header embeds the supplied logo',
    );
  }
  const faviconUrl = await page.locator('link[rel="icon"]').getAttribute('href');
  assert.ok(faviconUrl === expectedLogoUrl, 'Browser tab uses the supplied logo');
  for (const name of expected.workflows) await heading(name);
  await field('Search workflows').fill(inputs.searchMatch);
  await heading(expected.workflows[1]);
  assert.equal(await button(`Run ${expected.workflows[0]}`).count(), 0);
  await field('Search workflows').fill(inputs.searchMiss);
  await heading('No matching workflows');
  await button('Clear search').click();
  await heading(expected.workflows[0]);

  await button('Run workflows').click();
  assert.equal(await button('Workflow catalog').isVisible(), false);
  await button('Run workflows').click();
  const separator = page.getByRole('separator', { name: 'Resize preview navigation' });
  assert.equal(await separator.getAttribute('aria-valuenow'), '260');
  await separator.press('ArrowRight');
  assert.equal(await separator.getAttribute('aria-valuenow'), '272');

  await button(inputs.catalogLayout).click();
  assert.equal(await page.locator('.catalog-tiles').count(), 1);
  await button('Record choice').click();
  await page.reload();
  await button('Run setup').click();
  await button('Single screen').click();
  await button('Run').click();
  await button('Recorded · Reopen').waitFor();
  await button('Copy choices').click();
  await page.getByText(/Choices copied\.|Select the text below/).waitFor();
  const clipboard = page.getByRole('textbox', { name: 'Design choices to copy' });
  if (await clipboard.isVisible())
    assert.match(await clipboard.inputValue(), /Catalog layout: Compact tiles/);
  else await text('Choices copied.');
  await button('Recorded · Reopen').click();
  await text('0 of 9 decisions recorded');
  await button('Searchable list').click();
  assert.equal(await page.locator('.catalog-tiles').count(), 0);

  await tab('Designs').focus();
  await tab('Designs').press('ArrowRight');
  await heading('Business rules');
  await heading('Who can do what');
  await heading('States and history');
  await tab('Business rules').press('ArrowRight');
  await heading('Questions');
  for (const question of ['Q-01', 'Q-02']) await text(question);
  await tab('Questions').press('ArrowLeft');
  await page.getByRole('row', { name: /BR-03/ }).getByRole('button', { name: 'Run setup' }).click();
  await heading(expected.workflows[0]);

  const frame = page.locator('.app-preview');
  for (const preset of expected.presets) {
    await button(preset.label).click();
    await text(`${preset.width} × ${preset.height} px`);
    await button('Real size').click();
    assert.deepEqual(
      await frame.evaluate((element) => ({
        width: element.offsetWidth,
        height: element.offsetHeight,
      })),
      { width: preset.width, height: preset.height },
      `${preset.label} has the exact width and height in Real size`,
    );
    const real = await frame.boundingBox();
    assert.ok(real);
    assert.equal(real.height, preset.height);
    if (preset.label === 'Desktop') {
      const scroll = await page.locator('.preview-scroll').evaluate((element) => {
        element.scrollTo(element.scrollWidth, element.scrollHeight);
        return { x: element.scrollLeft, y: element.scrollTop };
      });
      assert.ok(scroll.x > 0 && scroll.y > 0, 'Real size can scroll horizontally and vertically');
    }

    await button('Fit').click();
    await page.clock.runFor(50);
    const fit = await frame.boundingBox();
    const stage = await page.locator('.preview-scroll').boundingBox();
    const workspace = await page.locator('.window-body').boundingBox();
    assert.ok(fit && stage && workspace);
    assert.ok(
      fit.width <= stage.width && fit.height <= stage.height,
      `${preset.label} fits on both axes`,
    );
    assert.ok(
      Math.abs(fit.width / fit.height - preset.width / preset.height) < 0.01,
      'Fit preserves proportions',
    );
    assert.ok(
      Math.abs(workspace.y + workspace.height - (fit.y + fit.height)) < 2,
      'The workspace extends to the full window height',
    );
  }
  const screenshotDirectory = process.env.AI_INSPECT_SCREENSHOTS;
  if (screenshotDirectory) {
    await page.screenshot({
      path: resolve(screenshotDirectory, 'ai-inspect-desktop-fit.png'),
      fullPage: true,
    });
  }
  for (const width of inputs.widths) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
      false,
      `Fit view at ${width}px`,
    );
  }
  await page.setViewportSize({ width: inputs.widths[0], height: 900 });
  await button('Compact').click();

  await button('Use saved folder').click();
  for (const kind of ['excel', 'word']) {
    await page.locator(`.setup-form [data-file-kind="${kind}"]`).waitFor();
  }
  await page
    .getByRole('combobox', { name: 'Saved folder', exact: true })
    .selectOption(inputs.folder);
  assert.equal(
    await page.getByRole('combobox', { name: /^Excel workbook/ }).inputValue(),
    expected.workbook,
  );
  assert.equal(
    await page.getByRole('combobox', { name: /^Word template/ }).inputValue(),
    expected.template,
  );
  const savedFolder = page.getByRole('combobox', { name: 'Saved folder', exact: true });
  const workspaceNav = page.getByRole('navigation', { name: 'AI Inspect workspace' });
  await savedFolder.selectOption(inputs.alternateFolder);
  await workspaceNav.getByRole('button', { name: 'Workflows' }).click();
  await button(`Run ${expected.workflows[0]}`).click();
  assert.equal(await button('Use saved folder').getAttribute('aria-pressed'), 'true');
  assert.equal(await savedFolder.inputValue(), inputs.alternateFolder);

  await button('Choose files').click();
  await workspaceNav.getByRole('button', { name: 'Workflows' }).click();
  await button(`Run ${expected.workflows[0]}`).click();
  assert.equal(await button('Choose files').getAttribute('aria-pressed'), 'true');
  assert.equal(await savedFolder.count(), 0);

  await button('Use saved folder').click();
  assert.equal(await savedFolder.inputValue(), inputs.alternateFolder);
  await savedFolder.selectOption(inputs.folder);
  const fieldsPane = page.locator('.setup-fields');
  const actions = page.locator('.setup-actions');
  const initialOffset = await actions.evaluate((element) => element.offsetTop);
  const scrollDistance = await fieldsPane.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
    return element.scrollTop;
  });
  assert.ok(scrollDistance > 0, 'Setup fields scroll in the compact preview');
  assert.equal(await actions.evaluate((element) => element.offsetTop), initialOffset);
  await submitReport(page, inputs.reportDate);
  await page.clock.runFor(950);
  await heading(expected.word);
  const outputList = page.getByRole('list', { name: 'Output files' });
  assert.equal(await outputList.getByRole('listitem').count(), 1);
  await outputList.locator('[data-file-kind="word"]').waitFor();
  const result = page.getByRole('region', { name: 'Workflow results' });
  assert.equal(await result.locator('dl, table, iframe').count(), 0, 'No inline document preview');
  assert.doesNotMatch(await result.innerText(), /Sample [AB]|% complete/);
  assert.equal(await button('Save all').count(), 0, 'Single outputs omit Save all');
  const bytes = await downloadResult(page, expected.word);
  assert.match(
    readStoredZipEntry(bytes, '[Content_Types].xml'),
    /wordprocessingml\.document\.main\+xml/,
  );
  const body = readStoredZipEntry(bytes, 'word/document.xml');
  for (const value of expected.wordText)
    assert.ok(body.includes(value), `Word body contains ${value}`);

  await button('Workflows').click();
  await button(`Run ${expected.workflows[1]}`).click();
  await page
    .getByRole('navigation', { name: 'Preview screens' })
    .getByRole('button', { name: 'Report result' })
    .click();
  await heading(expected.word);
  await button('Workflows').click();
  await button(`Run ${expected.workflows[1]}`).click();
  await page.getByRole('combobox', { name: /^Site notes/ }).selectOption('Site notes.txt');
  await submitReport(page, inputs.notesDate);
  await page.clock.runFor(950);
  await heading(expected.text);
  assert.equal(await outputList.getByRole('listitem').count(), 1);
  await outputList.locator('[data-file-kind="text"]').waitFor();
  assert.equal(await button('Save all').count(), 0, 'Single text outputs omit Save all');
  const plainText = await downloadResult(page, expected.text);
  assert.equal(plainText.toString(), expected.textContent);
}

async function checkRequiredBorder(field, invalid, surface = field) {
  const selector = invalid ? '[aria-invalid="true"]' : ':not([aria-invalid="true"])';
  await field.and(field.page().locator(selector)).waitFor();
  const color = await surface.evaluate((element) => getComputedStyle(element).borderTopColor);
  assert.equal(color, invalid ? 'rgb(180, 35, 50)' : 'rgb(124, 144, 173)');
}

async function empty(page, { inputs, expected }) {
  const { button, heading, text } = controls(page);
  await heading(expected.emptyCatalog);
  await button('Report result').click();
  await heading(expected.emptyResult);
  await button('Review inputs').click();
  await button('Compact').click();
  const folder = page.getByRole('combobox', { name: 'Saved folder', exact: true });
  await button('Use saved folder').click();
  await checkRequiredBorder(folder, false);
  await button('Run workflow').click();
  await checkRequiredBorder(folder, true);
  await checkRequiredBorder(page.locator('.setup-form input[type="date"]'), true);
  await folder.selectOption('Weekly inspection');
  await checkRequiredBorder(folder, false);
  await checkRequiredBorder(page.locator('.setup-form input[type="date"]'), true);
  assert.equal(await page.locator('.file-field [aria-invalid="true"]').count(), 0);
  await folder.selectOption('');
  await button('Choose files').click();
  await button('Guided steps').click();
  const workspace = page.locator('.window-body');
  async function distanceToWindowEdge(label) {
    const action = await button(label).boundingBox();
    const bottom = await workspace.boundingBox();
    assert.ok(action && bottom);
    return bottom.y + bottom.height - (action.y + action.height);
  }
  const continueDistance = await distanceToWindowEdge('Review run details');
  assert.ok(
    continueDistance >= 0 && continueDistance < 40,
    'Review run details sits just above the window edge',
  );
  await button('Review run details').click();
  await text(expected.fileError);
  await button('Use saved folder').click();
  assert.equal(
    await page.getByRole('combobox', { name: 'Saved folder', exact: true }).inputValue(),
    '',
  );
  await button('Choose files').click();
  const workbook = page.getByRole('combobox', { name: /^Excel workbook/ });
  const template = page.getByRole('combobox', { name: /^Word template/ });
  await checkRequiredBorder(workbook, true);
  await checkRequiredBorder(template, true);
  await workbook.selectOption(inputs.workbook);
  await checkRequiredBorder(workbook, false);
  await checkRequiredBorder(template, true);
  await button('Review run details').click();
  await text(expected.templateError);
  const workbookBox = await workbook.boundingBox();
  const templateBox = await template.boundingBox();
  assert.ok(workbookBox && templateBox);
  assert.ok(templateBox.y >= workbookBox.y + workbookBox.height, 'File inputs stack vertically');
  assert.ok(
    Math.abs(templateBox.height - workbookBox.height) < 1,
    'A field error does not stretch other inputs',
  );
  assert.equal(await workbook.inputValue(), inputs.workbook);
  await template.selectOption(inputs.template);
  await checkRequiredBorder(template, false);
  await button('Review run details').click();
  for (const action of ['Back to input files', 'Run workflow']) {
    assert.ok(
      Math.abs((await distanceToWindowEdge(action)) - continueDistance) < 1,
      `${action} is anchored at the same height as Review run details`,
    );
  }
  await button('Back to input files').click();
  assert.ok(Math.abs((await distanceToWindowEdge('Review run details')) - continueDistance) < 1);
  await button('Review run details').click();
  await button('Run workflow').click();
  await text(expected.dateError);
  const date = page.locator('.setup-form input[type="date"]');
  await checkRequiredBorder(date, true);
  await date.fill(inputs.reportDate);
  await checkRequiredBorder(date, false);
  await button('Run workflow').click();
  await page.clock.runFor(950);
  await heading(expected.word);

  await button('Author').click();
  await text(expected.emptyChat);
  const message = page.getByRole('textbox', { name: 'Message' });
  const composer = page.locator('.composer');
  const send = button('Send');
  const attachFiles = button('Attach files');
  assert.equal(await attachFiles.getAttribute('title'), 'Attach files');
  assert.equal((await attachFiles.textContent()).trim(), '', 'The attachment button is icon-only');
  assert.equal(await send.getAttribute('title'), 'Send');
  assert.equal((await send.textContent()).trim(), '', 'The Send button is icon-only');
  assert.equal(await button('Use samples').count(), 0);
  await message.click();
  assert.equal(await message.evaluate((element) => getComputedStyle(element).outlineStyle), 'none');
  await attachFiles.focus();
  await attachFiles.press('Tab');
  assert.equal(await message.evaluate((element) => element === document.activeElement), true);
  assert.equal(
    await message.evaluate((element) => getComputedStyle(element).outlineStyle),
    'solid',
  );
  assert.equal(await message.evaluate((el) => el.spellcheck), false);
  await message.fill('Test');
  assert.equal(await message.evaluate((el) => getComputedStyle(el).outlineStyle), 'none');
  await message.fill('');
  const initialField = await message.boundingBox();
  const initialSend = await send.boundingBox();
  const initialAttachment = await attachFiles.boundingBox();
  assert.ok(initialField && initialSend && initialAttachment);
  assert.ok(initialAttachment.x < initialField.x && initialField.x < initialSend.x);
  assert.ok(Math.abs(initialAttachment.y - initialField.y) < 1);
  assert.ok(Math.abs(initialSend.y - initialField.y) < 1);
  assert.ok(
    Math.abs(initialField.height - initialSend.height) < 2,
    'The composer starts at one line',
  );
  const border = await attachFiles.evaluate((element) => {
    const { borderTopColor, borderTopStyle } = getComputedStyle(element);
    return { color: borderTopColor, style: borderTopStyle };
  });
  assert.deepEqual(border, { color: 'rgb(124, 144, 173)', style: 'solid' });
  assert.equal(
    await message.evaluate((element) => getComputedStyle(element).borderTopWidth),
    '0px',
  );
  await message.fill(inputs.multilinePrompt);
  const [fieldBounds, buttonBounds, formBounds] = await Promise.all([
    message.boundingBox(),
    send.boundingBox(),
    composer.boundingBox(),
  ]);
  assert.ok(fieldBounds && buttonBounds && formBounds);
  assert.ok(fieldBounds.height > initialField.height, 'The message box grows for multiple lines');
  assert.ok(
    Math.abs(buttonBounds.y + buttonBounds.height - (fieldBounds.y + fieldBounds.height)) < 2,
    'Send stays aligned to the bottom of the growing text field',
  );
  assert.ok(formBounds.y + formBounds.height > buttonBounds.y + buttonBounds.height);
  await message.fill(Array(20).fill(inputs.multilinePrompt).join('\n'));
  assert.ok(await message.evaluate((element) => element.scrollHeight > element.clientHeight));
  await message.clear();
  const cleared = await message.boundingBox();
  assert.ok(cleared && Math.abs(cleared.height - initialField.height) < 1);
  await button('Send').click();
  await text('Enter a message to continue.');
  await checkRequiredBorder(message, true, composer);
  await message.fill('   ');
  await checkRequiredBorder(message, true, composer);
  await message.fill(inputs.prompt);
  await checkRequiredBorder(message, false, composer);
  assert.equal(await button('Set up trial').isEnabled(), false);
  await button('Trial & publication').click();
  await heading(expected.emptyTrial);
  assert.equal(await button('Approve and publish workflow').count(), 0);
  await button('Back to authoring').click();
  const nextFileChooser = page.waitForEvent('filechooser');
  await attachFiles.press('Enter');
  const fileChooser = await nextFileChooser;
  await fileChooser.setFiles([
    { name: inputs.attachment, mimeType: 'text/plain', buffer: Buffer.from('Fictional note') },
    {
      name: inputs.rejectedAttachment,
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('Unsupported'),
    },
  ]);
  await text(inputs.attachment);
  await page.locator('.attachments [data-file-kind="text"]').waitFor();
  assert.equal(await page.getByText(inputs.rejectedAttachment, { exact: true }).count(), 0);
  await button(`Remove ${inputs.attachment}`).click();
  assert.equal(await page.getByText(inputs.attachment, { exact: true }).count(), 0);
  await page.getByRole('textbox', { name: 'Message' }).fill(inputs.prompt);
  await button('Send').click();
  await button('Stop').click();
  await page.clock.runFor(5000);
  assert.equal(await button('Set up trial').isEnabled(), false);
}

async function issue(page, { inputs, expected }) {
  const { button, field, heading, text } = controls(page);
  await button('Report result').click();
  await heading(expected.runFailure);
  await page
    .getByRole('navigation', { name: 'Preview screens' })
    .getByRole('button', { name: 'Run setup' })
    .click();
  await submitReport(page, inputs.reportDate);
  await heading('Processing files');
  await page.clock.runFor(950);
  await heading(expected.runFailure);
  await button('Review inputs').click();
  assert.equal(await field('Report date').inputValue(), inputs.reportDate);
  await submitReport(page, inputs.reportDate);
  await button('Stop').click();
  await page.clock.runFor(950);
  await heading(expected.cancelled);
  await button('Review inputs').click();
  await submitReport(page, inputs.reportDate);
  await page.clock.runFor(950);
  await heading(expected.word);

  await button('Author').click();
  const nextFileChooser = page.waitForEvent('filechooser');
  await button('Attach files').click();
  const fileChooser = await nextFileChooser;
  await fileChooser.setFiles(
    expected.attachmentIcons.map(({ file }) => ({
      name: file,
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('Fictional attachment'),
    })),
  );
  for (const { file, kind, color, background } of expected.attachmentIcons) {
    const attachment = page.locator('.attachments li').filter({ hasText: file });
    const icon = attachment.locator(`[data-file-kind="${kind}"]`);
    const colors = await icon.evaluate((element) => {
      const { color: foreground, backgroundColor: background } = getComputedStyle(element);
      return { foreground, background };
    });
    assert.equal(colors.foreground, color);
    if (background) assert.equal(colors.background, background);
    const [dark, light] = [luminance(colors.foreground), luminance(colors.background)].sort(
      (a, b) => a - b,
    );
    assert.ok((light + 0.05) / (dark + 0.05) >= 3, `${kind} icon contrast`);
  }
  await button('Set up trial').click();
  await text('Building the workflow');
  await checkProgress(page, 'Trial setup');
  await page.clock.runFor(4000);
  await page.getByRole('heading', { name: 'Trial setup ready' }).waitFor();
  await page.clock.runFor(1000);
  await heading('Trial setup');
  await checkProgress(page, 'Trial setup');
  const trialSetup = page.getByRole('form', { name: 'Trial setup' });
  assert.equal(await trialSetup.getByRole('list', { name: 'Selected test inputs' }).count(), 0);
  assert.equal(await page.getByText('Reference match', { exact: true }).count(), 0);
  await button('Generate and compare outputs').click();
  await text('Choose at least one test file.');
  await checkRequiredBorder(button('Add test files'), true);
  await checkRequiredBorder(trialSetup.getByRole('combobox'), true);
  await text(expected.missingReference);

  async function chooseTrialFiles(action, names) {
    const chooserEvent = page.waitForEvent('filechooser');
    await trialSetup.getByRole('button', { name: action, exact: true }).click();
    const chooser = await chooserEvent;
    await chooser.setFiles(
      names.map((name) => ({
        name,
        mimeType: 'application/octet-stream',
        buffer: Buffer.from('Independent fictional trial file'),
      })),
    );
  }

  const selectedInputs = trialSetup.getByRole('list', { name: 'Selected test inputs' });
  await chooseTrialFiles('Add test files', [inputs.testFiles[0], inputs.removeTestFile]);
  await checkRequiredBorder(button('Add test files'), false);
  await checkRequiredBorder(trialSetup.getByRole('combobox'), true);
  await chooseTrialFiles('Add test files', [inputs.testFiles[1]]);
  assert.equal(await selectedInputs.getByRole('listitem').count(), 3);
  await selectedInputs.getByRole('button', { name: `Remove ${inputs.removeTestFile}` }).click();
  assert.equal(await selectedInputs.getByRole('listitem').count(), 2);
  for (const file of inputs.testFiles)
    await selectedInputs.getByText(file, { exact: true }).waitFor();
  await button('Generate and compare outputs').click();
  await text(expected.missingReference);
  await chooseTrialFiles('Add expected files', [inputs.uploadedReference]);
  await text('1 of 1 outputs matched');
  await checkRequiredBorder(trialSetup.getByRole('combobox'), false);
  await button('Generate and compare outputs').click();
  const trialResults = page.getByRole('region', { name: 'Trial results' });
  const progress = page.getByRole('region', { name: 'Trial progress' });
  await progress.getByText('Receiving test files', { exact: true }).waitFor();
  assert.equal(await trialResults.count(), 0);
  assert.equal(await button('Approve and publish workflow').count(), 0);
  await button('Stop').click();
  await page.clock.runFor(5000);
  assert.equal(await trialResults.count(), 0);
  assert.equal(await selectedInputs.getByRole('listitem').count(), 2);
  await text('1 of 1 outputs matched');

  await button('Generate and compare outputs').click();
  await progress.getByText('Receiving test files', { exact: true }).waitFor();
  const workspaceBack = page.locator('.app-main .back');
  await workspaceBack.getByText('Authoring', { exact: true }).click();
  assert.equal(await button('Send').isEnabled(), false);
  await page.clock.runFor(2600);
  await button('View trial progress').click();
  await progress.getByText('Comparing results', { exact: true }).waitFor();
  assert.equal(await trialResults.count(), 0);
  await page.clock.runFor(1400);
  await page.getByRole('heading', { name: 'Comparison complete' }).waitFor();
  await page.clock.runFor(1000);
  await heading('Review trial');
  await checkProgress(page, 'Review trial');
  await checkTrialRuleRow(trialResults);
  await checkTrialFilePair(
    trialResults,
    expected.assistantReference,
    inputs.uploadedReference,
    'word',
  );
  const reviewInputs = trialResults.getByRole('list', { name: 'Test inputs' });
  assert.equal(await reviewInputs.getByRole('button').count(), 0);
  await reviewInputs.locator('[data-file-kind="excel"]').waitFor();
  await reviewInputs.locator('[data-file-kind="word"]').waitFor();
  await text(expected.mismatchChecks);
  await text(expected.mismatch);
  await trialResults.getByText('Body / Table 1 · Row 4 · Column 2 / Paragraph 1').waitFor();
  assert.deepEqual(await trialResults.locator('.difference-values dd').allTextContents(), [
    'Progress 75%',
    'Progress 50%',
  ]);
  await button('Fix with AI').waitFor();
  await button('Override and publish').click();
  await button('Cancel').click();
  assert.equal(await button('Publish anyway').count(), 0);
  const trialDocument = await downloadFromFallback(
    page,
    button('Save trial output'),
    'Trial - ' + expected.assistantReference,
  );
  assert.match(readStoredZipEntry(trialDocument, 'word/document.xml'), /Trial output/);
  if (process.env.AI_INSPECT_SCREENSHOTS) {
    await page.screenshot({
      path: resolve(process.env.AI_INSPECT_SCREENSHOTS, 'ai-inspect-review-trial.png'),
    });
  }
  await workspaceBack.getByText('Trial setup', { exact: true }).click();
  await heading('Trial setup');
  await checkProgress(page, 'Trial setup');
  await text('1 of 1 outputs matched');
  assert.equal(await selectedInputs.getByRole('listitem').count(), 2);
  await button('Back to authoring').click();
  await button('Compact').click();
  const messageField = page.getByRole('textbox', { name: 'Message' });
  const conversation = page.getByRole('log', { name: 'Conversation' });
  const composer = page.locator('.composer');
  const workspace = page.locator('.window-body');
  const headerTrial = page.locator('.author-heading').getByRole('button', { name: 'Set up trial' });
  await headerTrial.waitFor();
  assert.match(
    await page
      .locator('.conversation-history')
      .evaluate((element) => getComputedStyle(element, '::after').backgroundImage),
    /linear-gradient/,
  );
  async function composerDistanceToWindowEdge() {
    const [bar, bottom] = await Promise.all([composer.boundingBox(), workspace.boundingBox()]);
    assert.ok(bar && bottom);
    return bottom.y + bottom.height - bar.y - bar.height;
  }
  const composerGap = await composerDistanceToWindowEdge();
  assert.ok(composerGap >= 0 && composerGap < 40, 'The composer sits just above the window edge');
  await messageField.fill(inputs.interruptPrompt);
  await messageField.press('Enter');
  const typing = conversation.locator('.activity');
  const dots = typing.locator('[data-phase=current] .activity-dot');
  await typing.waitFor();
  assert.match(await typing.innerText(), /Reading your request/);
  assert.equal(await composer.getByRole('button', { name: 'Send', exact: true }).count(), 0);
  const stopIcon = composer.getByRole('button', { name: 'Stop', exact: true }).locator('svg');
  assert.equal(await stopIcon.evaluate((el) => getComputedStyle(el).fill), 'rgb(180, 35, 50)');
  assert.equal(await headerTrial.isEnabled(), false);
  assert.equal(await dots.count(), 1);
  assert.equal(
    await dots.evaluate((el) => getComputedStyle(el, '::after').animationName),
    'rail-beacon',
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await dots.evaluate((el) => getComputedStyle(el, '::after').animationName), 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const sentTurn = conversation
    .locator('.message-user')
    .filter({ hasText: inputs.interruptPrompt });
  const sentFiles = sentTurn.getByRole('list', { name: 'Attached files' });
  assert.equal(await sentFiles.getByRole('listitem').count(), expected.attachmentIcons.length);
  for (const { file } of expected.attachmentIcons) {
    await sentFiles.getByText(file, { exact: true }).waitFor();
  }
  assert.equal(await page.locator('.composer .attachments').count(), 0);
  assert.equal(await sentFiles.getByRole('button').count(), 0);
  await sentTurn.locator('.message-icon .lucide-user-round').waitFor();
  const fileBounds = await sentFiles.boundingBox();
  const bubbleBounds = await sentTurn.locator('.message-bubble').boundingBox();
  assert.ok(fileBounds && bubbleBounds && fileBounds.y + fileBounds.height <= bubbleBounds.y);
  await button('Stop').click();
  await page.clock.runFor(5000);
  await text('Turn stopped. You can continue the conversation.');
  assert.equal(await typing.count(), 0);
  const longIdentifier = inputs.longIdentifier.repeat(6);
  await messageField.fill(inputs.correctionPrompt);
  await messageField.press('Shift+Enter');
  assert.equal(await messageField.inputValue(), `${inputs.correctionPrompt}\n`);
  assert.equal(await typing.count(), 0, 'Shift+Enter does not send');
  await page.keyboard.insertText(longIdentifier);
  await messageField.press('Enter');
  await typing.waitFor();
  await conversation.evaluate((element) => {
    element.scrollTop = 0;
  });
  assert.equal(await conversation.evaluate((element) => element.scrollTop), 0);
  await page.clock.runFor(4000);
  await text('Reply ready');
  await page.clock.runFor(1000);
  assert.equal(await typing.count(), 0);
  const scroll = await conversation.evaluate((element) => ({
    top: element.scrollTop,
    remaining: element.scrollHeight - element.clientHeight - element.scrollTop,
  }));
  assert.ok(
    scroll.top > 0 && Math.abs(scroll.remaining) < 2,
    'The reply scrolls the transcript to the bottom',
  );
  assert.ok(Math.abs((await composerDistanceToWindowEdge()) - composerGap) < 1);
  const followupTurn = conversation
    .locator('.message-user')
    .filter({ hasText: inputs.correctionPrompt });
  assert.equal(await followupTurn.getByRole('list', { name: 'Attached files' }).count(), 0);
  assert.equal(await sentFiles.getByRole('listitem').count(), expected.attachmentIcons.length);
  const user = await followupTurn.boundingBox();
  const latestReply = conversation.locator('.message-assistant').last();
  const assistant = await latestReply.boundingBox();
  const log = await conversation.boundingBox();
  assert.ok(user && assistant && log);
  assert.ok(Math.abs(assistant.x - log.x) < 2, 'Assistant messages align to the left');
  assert.ok(user.x > assistant.x, 'User messages align to the right');
  assert.ok(user.width <= log.width * 0.77 && assistant.width <= log.width * 0.77);
  assert.ok(
    await followupTurn
      .locator('p')
      .evaluate((element) => element.scrollWidth <= element.clientWidth),
  );
  const returnedFiles = latestReply.getByRole('list', { name: 'Files from the assistant' });
  assert.equal(await returnedFiles.getByRole('button').count(), 2);
  const replyBubble = await latestReply.locator('.message-bubble').boundingBox();
  const returnedBounds = await returnedFiles.boundingBox();
  assert.ok(
    replyBubble && returnedBounds && returnedBounds.y >= replyBubble.y + replyBubble.height,
  );
  const reportDownload = await checkAssistantFile(page, returnedFiles, {
    name: expected.assistantReference,
    kind: 'word',
    color: expected.attachmentIcons.find(({ kind }) => kind === 'word').color,
  });
  await checkAssistantFile(page, returnedFiles, {
    name: expected.followupReference,
    kind: 'text',
    color: expected.attachmentIcons.find(({ kind }) => kind === 'text').color,
  });
  const report = await downloadFromFallback(page, reportDownload, expected.assistantReference);
  assert.match(readStoredZipEntry(report, 'word/document.xml'), /Weekly inspection report/);
  await button('Live trial panel').click();
  await headerTrial.click();
  await text('Building the workflow');
  await checkProgress(page, 'Trial setup');
  await page.clock.runFor(5000);
  await chooseTrialFiles('Add test files', inputs.testFiles);
  await chooseTrialFiles('Add expected files', [expected.followupReference]);
  await text('1 of 2 outputs matched');
  await button('Generate and compare outputs').click();
  await text(expected.missingReference);
  const unmatched = trialSetup.getByRole('combobox', {
    name: 'Reference for ' + expected.assistantReference,
  });
  const matched = trialSetup.getByRole('combobox', {
    name: 'Reference for ' + expected.followupReference,
  });
  await checkRequiredBorder(unmatched, true);
  await checkRequiredBorder(matched, false);
  const uploadedReferences = trialSetup.getByRole('list', { name: 'Uploaded reference files' });
  await uploadedReferences
    .getByRole('button', { name: `Remove ${expected.followupReference}` })
    .click();
  await text('0 of 2 outputs matched');
  await checkRequiredBorder(matched, true);
  await chooseTrialFiles('Add expected files', [expected.followupReference]);
  await chooseTrialFiles('Add expected files', [inputs.uploadedReference]);
  await text('1 of 2 outputs matched');
  await button('Use examples for unmatched outputs').click();
  await text('2 of 2 outputs matched');
  await checkRequiredBorder(unmatched, false);
  await checkRequiredBorder(matched, false);
  await trialSetup
    .getByRole('combobox', { name: `Reference for ${expected.assistantReference}`, exact: true })
    .selectOption({ label: inputs.uploadedReference });
  assert.equal(await trialSetup.getByRole('checkbox', { name: 'Table structure' }).count(), 0);
  await button('Generate and compare outputs').click();
  await progress.getByText('Receiving test files', { exact: true }).waitFor();
  await page.clock.runFor(2600);
  await progress.getByText('Comparing results', { exact: true }).waitFor();
  await page.clock.runFor(2400);
  await checkTrialFilePair(
    trialResults,
    expected.assistantReference,
    inputs.uploadedReference,
    'word',
  );
  await checkTrialFilePair(
    trialResults,
    expected.followupReference,
    expected.followupReference,
    'text',
  );
  await trialResults.getByText('Table structure', { exact: true }).waitFor();
  const trialArchive = await downloadFromFallback(
    page,
    button('Save trial outputs (ZIP)'),
    'Trial outputs - 2026-11-27.zip',
  );
  assert.match(readStoredZipEntry(trialArchive, expected.followupReference), /Trial output/);
  await text(expected.passedChecks);
  await checkProgress(page, 'Review trial');
  await messageField.fill('An unsent draft');
  await button('Approve and publish workflow').click();
  await checkProgress(page, 'Published');
  await conversation.getByText('Start with a workflow goal', { exact: true }).waitFor();
  assert.equal(await messageField.inputValue(), '');
  assert.equal(
    await conversation.getByRole('list', { name: 'Files from the assistant' }).count(),
    0,
  );
  assert.equal(await headerTrial.isEnabled(), false);
  await button('View workflow catalog').click();
  await button(`Run ${expected.published}`).waitFor();
}

async function checkTrialRuleRow(results) {
  const rules = results.locator('.checks .workflow-rules');
  const title = rules.getByText('Workflow rules', { exact: true });
  const show = rules.getByRole('button', { name: 'Show details' });
  const next = results.locator('.checks > li').nth(1).locator('strong').first();
  await show.waitFor();
  assert.equal(await show.getAttribute('aria-expanded'), 'false');
  assert.equal(await rules.getByText('Automatically applied').isVisible(), false);
  assert.ok(
    await rules.evaluate((node) => {
      const style = getComputedStyle(node);
      return (
        style.borderWidth === '0px' &&
        style.padding === '0px' &&
        style.backgroundColor === 'rgba(0, 0, 0, 0)'
      );
    }),
    'The rules row has no nested panel',
  );
  const [label, toggle, other] = await Promise.all([
    title.boundingBox(),
    show.boundingBox(),
    next.boundingBox(),
  ]);
  assert.ok(label && toggle && other);
  assert.ok(
    Math.abs(label.x - other.x) < 1 && Math.abs(toggle.x - label.x) < 1,
    'Result labels and details align',
  );
  assert.ok(toggle.y >= label.y + label.height - 1, 'Show details sits below Workflow rules');
  await show.press('Enter');
  const hide = rules.getByRole('button', { name: 'Hide details' });
  assert.equal(await hide.getAttribute('aria-expanded'), 'true');
  const finding = rules.getByText(/All expected fields are present/);
  await finding.waitFor();
  await hide.press('Space');
  assert.equal(await finding.isVisible(), false);
}

async function checkTrialFilePair(results, output, reference, kind) {
  const pairs = results.getByRole('list', { name: 'Compared outputs and references' });
  const pair = pairs.getByRole('listitem').filter({
    has: results.page().locator('.file-chip:first-child').getByText(output, { exact: true }),
  });
  const chips = pair.locator('.file-chip');
  await chips.nth(0).getByText(output, { exact: true }).waitFor();
  await chips.nth(1).getByText(reference, { exact: true }).waitFor();
  assert.equal(await pair.locator(`[data-file-kind="${kind}"]`).count(), 2);
  assert.equal(await pair.getByRole('button').count(), 0);
  assert.ok(await pair.evaluate((element) => element.scrollWidth <= element.clientWidth));
}

async function assistantBatch(page, { inputs, expected }) {
  const { button } = controls(page);
  await button('Author').click();
  const field = page.getByRole('textbox', { name: 'Message' });
  await field.fill(inputs.prompt);
  await field.press('Enter');
  await page.clock.runFor(5000);
  const reply = page
    .getByRole('log', { name: 'Conversation' })
    .locator('.message-assistant')
    .last();
  const files = reply.getByRole('list', { name: 'Files from the assistant' });
  assert.equal(await files.getByRole('button').count(), 1);
  await files.getByText(`${expected.count} files`, { exact: true }).waitFor();
  const archiveDownload = await checkAssistantFile(page, files, {
    name: expected.archive,
    kind: 'archive',
    color: expected.archiveColor,
  });
  const archive = await downloadFromFallback(page, archiveDownload, expected.archive);
  const entries = readStoredZip(archive);
  assert.equal(entries.size, expected.count);
  assert.ok(entries.has(expected.first) && entries.has(expected.word));
  await button('Set up trial').click();
  await page.clock.runFor(5000);
  await button('Show unmatched only').click();
  await button('Use examples for unmatched outputs').click();
  assert.equal(await page.locator('.trial-pairs li').count(), 0);
  await button('Show all outputs').click();
  assert.equal(await page.locator('.trial-pairs li').count(), expected.count);
}

async function multiOutput(page, { inputs, expected }) {
  const { button, text } = controls(page);
  await button(`Run ${inputs.workflow}`).click();
  await button('Choose files').click();
  const fields = page.getByRole('combobox');
  assert.equal(await fields.count(), inputs.files.length);
  for (const file of inputs.files) {
    await page.getByRole('combobox', { name: file.label, exact: true }).selectOption(file.name);
  }
  await submitReport(page, inputs.date);
  await page.clock.runFor(950);
  await text('Files ready');

  const rows = page.getByRole('list', { name: 'Output files' }).getByRole('listitem');
  assert.equal(await rows.count(), expected.outputs.length);
  const bundle = await downloadZip(page, expected.archive);
  assert.deepEqual(
    [...bundle.keys()],
    expected.outputs.map((output) => output.name),
  );
  let previousBottom = 0;
  for (const [index, output] of expected.outputs.entries()) {
    const row = rows.nth(index);
    await row.getByRole('heading', { name: output.name, exact: true }).waitFor();
    const bounds = await row.boundingBox();
    assert.ok(bounds && bounds.y >= previousBottom, 'Outputs appear on separate vertical rows');
    previousBottom = bounds.y + bounds.height;
  }
  for (const output of expected.outputs) {
    const bytes = await downloadResult(page, output.name);
    assert.deepEqual(
      bundle.get(output.name),
      bytes,
      'Save all and individual Save return identical bytes',
    );
    if (output.wordText) {
      const body = readStoredZipEntry(bytes, 'word/document.xml');
      for (const value of output.wordText) {
        assert.ok(body.includes(value), `Word body contains ${value}`);
      }
    } else {
      assert.equal(bytes.toString(), output.text);
    }
  }
}

async function largeBatch(page, { inputs, expected }) {
  const { button, text } = controls(page);
  await button('Compact').click();
  await button(`Run ${inputs.workflow}`).click();
  await button('Choose files').click();
  assert.equal(await page.getByRole('combobox').count(), inputs.files.length);

  const setup = page.getByRole('region', { name: 'Workflow setup fields' });
  const actions = page.locator('.setup-actions');
  const actionOffset = await actions.evaluate((element) => element.offsetTop);
  for (const file of inputs.files) {
    await setup.getByRole('combobox', { name: file.label, exact: true }).selectOption(file.name);
  }
  const setupScroll = await setup.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
    return element.scrollTop;
  });
  assert.ok(setupScroll > 0, 'Seven inputs are scrollable in the compact preview');
  assert.equal(await actions.evaluate((element) => element.offsetTop), actionOffset);
  await submitReport(page, inputs.date);
  await page.clock.runFor(950);
  await text('Files ready');

  const results = page.getByRole('region', { name: 'Workflow results' });
  const rows = results.getByRole('list', { name: 'Output files' }).getByRole('listitem');
  assert.equal(await rows.count(), expected.count);
  const bundle = await downloadZip(page, expected.archive);
  const names = Array.from(
    { length: expected.count },
    (_, index) => `${expected.entryPrefix}${String(index + 1).padStart(2, '0')}.txt`,
  );
  assert.deepEqual([...bundle.keys()], names);
  assert.equal(bundle.get(expected.first.name)?.toString(), expected.first.text);
  assert.equal(bundle.get(expected.last.name)?.toString(), expected.last.text);
  assert.equal((await downloadResult(page, expected.first.name)).toString(), expected.first.text);
  const workspace = page.locator('.window-body');
  const workspaceBefore = await workspace.boundingBox();
  const scrollDistance = await results.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
    return element.scrollTop;
  });
  assert.ok(scrollDistance > 0, 'The output list scrolls within the app');
  const workspaceAfter = await workspace.boundingBox();
  assert.ok(
    workspaceBefore && workspaceAfter && Math.abs(workspaceAfter.y - workspaceBefore.y) < 1,
  );
  const resultViewport = await results.boundingBox();
  const lastRow = await rows.last().boundingBox();
  assert.ok(resultViewport && lastRow && lastRow.y >= resultViewport.y);
  assert.ok(lastRow.y + lastRow.height <= resultViewport.y + resultViewport.height);
  assert.equal((await downloadResult(page, expected.last.name)).toString(), expected.last.text);
}

async function catalogRefresh(page, { inputs, expected }) {
  const { button, field, heading, text } = controls(page);
  const search = field('Search workflows');
  const refresh = button('Refresh workflows');
  assert.equal(await refresh.getAttribute('title'), 'Refresh workflows');
  assert.equal((await refresh.textContent()).trim(), '', 'The refresh control is icon-only');
  for (const preset of ['Compact', 'Laptop', 'Desktop']) {
    await button(preset).click();
    const toolbar = [search, page.locator('.catalog-count'), refresh, button('New workflow')];
    const boxes = await Promise.all(toolbar.map((control) => control.boundingBox()));
    assert.ok(boxes.every(Boolean));
    const centers = boxes.map((box) => box.y + box.height / 2);
    assert.ok(Math.max(...centers) - Math.min(...centers) < 2, `${preset} uses one toolbar row`);
    assert.ok(boxes.every((box, index) => !index || box.x > boxes[index - 1].x));
  }
  await field('Search workflows').fill(inputs.search);
  await heading('No matching workflows');
  await refresh.press('Enter');
  await text('Refreshing workflows…');
  assert.equal(await button('Refresh workflows').isEnabled(), false);
  await page.clock.runFor(400);
  await text('1 new workflow added.');
  await heading(expected.workflow);
  assert.equal(await field('Search workflows').inputValue(), inputs.search);
  await button('Refresh workflows').click();
  await page.clock.runFor(400);
  await text('Workflows are up to date.');
  assert.equal(await button(`Run ${expected.workflow}`).count(), 1);
  await button(`Run ${expected.workflow}`).click();
  await submitReport(page, inputs.date);
  await page.clock.runFor(950);
  assert.equal((await downloadResult(page, expected.file)).toString(), expected.text);
}

async function saveLocation(page, { inputs, expected }) {
  const { button, text } = controls(page);
  await page.evaluate((chosenName) => {
    const state = { prompts: [], committed: [], aborted: 0 };
    window.goldenPicker = state;
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: async ({ suggestedName }) => {
        state.prompts.push(suggestedName);
        const attempt = state.prompts.length;
        if (attempt === 1) throw new DOMException('Cancelled', 'AbortError');
        const name = attempt === 3 ? chosenName : suggestedName;
        let bytes = [];
        return {
          name,
          createWritable: async () => ({
            write: async (blob) => {
              if (attempt === 2) throw new DOMException('Cannot write', 'NotAllowedError');
              bytes = [...new Uint8Array(await blob.arrayBuffer())];
            },
            close: async () => {
              state.committed.push({ name, bytes });
            },
            abort: async () => {
              state.aborted++;
            },
          }),
        };
      },
    });
  }, expected.chosenName);
  await button(`Run ${inputs.workflow}`).click();
  await submitReport(page, inputs.date);
  await page.clock.runFor(950);
  await text('Files ready');

  const save = button(`Save ${expected.file}`);
  await save.click();
  assert.deepEqual(await page.evaluate(() => window.goldenPicker.prompts), []);
  await button('Choose location').click();
  await save.waitFor();
  assert.deepEqual(await page.evaluate(() => window.goldenPicker.committed), []);
  assert.equal(await page.getByRole('dialog', { name: 'Choose where to save' }).count(), 0);

  await save.click();
  await button('Choose location').click();
  await text(`Could not save ${expected.file}. Choose a writable location and try again.`);
  assert.equal(await page.evaluate(() => window.goldenPicker.aborted), 1);
  await save.click();
  await button('Choose location').click();
  await text(`Saved ${expected.chosenName}.`);
  await button('Save all').click();
  await button('Choose location').click();
  await text(`Saved ${expected.archive}.`);
  const state = await page.evaluate(() => window.goldenPicker);
  assert.deepEqual(state.prompts, [expected.file, expected.file, expected.file, expected.archive]);
  assert.equal(state.committed.length, 2);
  const [single, archive] = state.committed;
  assert.equal(Buffer.from(single.bytes).toString(), expected.text);
  const entries = readStoredZip(Buffer.from(archive.bytes));
  assert.deepEqual([...entries.keys()], expected.archiveEntries);
  assert.deepEqual(entries.get(expected.file), Buffer.from(single.bytes));
}

async function checkProgress(page, current) {
  const progress = page.getByRole('list', { name: 'Workflow creation progress' });
  const steps = progress.getByRole('listitem');
  const labels = ['Authoring', 'Trial setup', 'Review trial', 'Published'];
  const index = labels.indexOf(current);
  assert.equal(await steps.count(), labels.length);
  assert.equal(await progress.locator('[aria-current="step"]').count(), 1);
  assert.equal(await steps.nth(index).getAttribute('aria-current'), 'step');
  assert.equal(await steps.nth(index).innerText(), current);
  assert.equal(await progress.locator('.progress-dot svg').count(), index);
  assert.equal(await progress.locator('[aria-disabled="true"]').count(), labels.length - index - 1);
  assert.ok(await progress.evaluate((element) => element.scrollWidth <= element.clientWidth));
}

async function overrideTrial(page, { inputs, expected }) {
  const { button, text, heading } = controls(page);
  await button('Author').click();
  const nav = page.getByRole('navigation', { name: 'AI Inspect workspace' });
  await button('Set up trial').click();
  await button('Stop').click();
  await checkProgress(page, 'Authoring');
  await page.clock.runFor(5000);
  assert.equal(await page.getByRole('form', { name: 'Trial setup' }).count(), 0);
  await button('Set up trial').click();
  await nav.getByText('Workflows').click();
  await nav.locator('.spinner').waitFor();
  await page.clock.runFor(5000);
  await nav.getByText('Authoring').click();
  await button('Set up trial').click();
  await heading('Trial setup');
  await checkProgress(page, 'Trial setup');
  await page.getByLabel('Trial input files').setInputFiles({
    name: inputs.workbook,
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('Synthetic'),
  });
  await button('Use examples for unmatched outputs').click();
  await button('Generate and compare outputs').click();
  await page.clock.runFor(5000);
  await button('Override and publish').click();
  await button('Publish anyway').click();
  await text(expected.published);
  await checkProgress(page, 'Published');
  await button('View workflow catalog').click();
  await button('Run Progress review report').waitFor();
  await button('Author').click();
  const message = page.getByRole('textbox', { name: 'Message' });
  await message.fill(inputs.prompt);
  await message.press('Enter');
  await nav.getByText('Workflows').click();
  await nav.locator('.spinner').waitFor();
  await page.clock.runFor(5000);
  await nav.getByText('Authoring').click();
  await button('Set up trial').click();
  await text('Building the workflow');
  await checkProgress(page, 'Trial setup');
  await page.clock.runFor(5000);
  assert.equal(await button('Show details').getAttribute('aria-expanded'), 'false');
  assert.equal(await button('Refine rules in chat').isVisible(), false);
  const body = page.getByRole('checkbox', { name: 'Word body', exact: true });
  assert.ok(await body.isChecked());
  await button('Compare exact file bytes').click();
  assert.ok(!(await body.isChecked()));
  await button('Restore assistant suggestions').click();
  assert.ok(await body.isChecked());
  await button('About comparison').focus();
  await page.getByRole('tooltip').waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('tooltip').waitFor({ state: 'hidden' });
  await button('Show details').click();
  await button('Hide details').waitFor();
  await button('Refine rules in chat').click();
  assert.match(await message.inputValue(), /change the automatic checks/);
}

async function visualGolden(page, { exercise, inputs, expected }) {
  const { button } = controls(page);
  const click = (name) => button(name).click();
  await click('Visual');
  const rules = page.locator('.vp-rule');
  if (exercise === 'visual-excel') {
    await click('Add documents');
    await page.locator('.vp-dialog input').setInputFiles(
      inputs.files.map((name) => ({
        name,
        mimeType: 'application/octet-stream',
        buffer: Buffer.from('synthetic'),
      })),
    );
    await page.clock.runFor(1900);
    assert.deepEqual(await page.locator('.vp-name').allTextContents(), expected.tabs);
    for (const name of expected.tabs) {
      await click(name);
      await click(expected.cell);
      assert.equal(await page.locator('.vp-target').textContent(), name + ' · Progress · B2');
    }
  } else if (exercise === 'visual-link') {
    await click('Report.docx');
    await click(inputs.target);
    await click('Select source');
    await click('Progress.xlsx');
    await button(inputs.source).dragTo(button(inputs.last));
    await button('Remove ' + expected.reference).waitFor();
    await page.locator('#guide-text').fill(inputs.text);
    await click('Add instruction');
    await click('Remove Progress.xlsx');
    await page.getByRole('dialog').getByText(inputs.text).waitFor();
    await click('Remove document');
    assert.equal(await rules.count(), expected.remaining);
    assert.ok(await button('Start processing').isDisabled());
  } else if (exercise === 'visual-source') {
    assert.ok(await button('Save answer').isDisabled());
    await page.getByLabel('Write my own instructions').check();
    await page.locator('#guide-text').fill('Use the selected source for progress.');
    await click('Choose source');
    await click(inputs.source);
    await click('Save answer');
    assert.equal(await rules.count(), expected.instructions);
    assert.ok(await button('Start processing').isEnabled());
  } else if (exercise === 'visual-upload') {
    await click('Upload example documents');
    await page.clock.runFor(1900);
    await click('Add documents');
    await page.getByRole('dialog').getByRole('button', { name: inputs.file }).click();
    await page.clock.runFor(1900);
    await click('Remove ' + expected.copy);
    await click('Cancel');
    assert.equal(await page.locator('.vp-tab').count(), expected.tabs);
  } else {
    await click('Start processing');
    assert.equal(await page.locator('.activity-dot').count(), expected.dots);
    await click('Cancel');
    await click('Start processing');
    await page.clock.runFor(inputs.elapsed);
    await page.locator('.vp-paper').getByText(expected.processed, { exact: true }).waitFor();
    await click('Original');
    await page.locator('.vp-paper').getByText(expected.original, { exact: true }).waitFor();
    await click('Processed');
    await click('Approve results');
    assert.ok(await button('Download results').isEnabled());
    await click('Request corrections');
    await click('Start processing');
    await page.clock.runFor(inputs.elapsed);
    assert.ok(await button('Download results').isDisabled());
  }
}
const exercises = {
  'visual-excel': visualGolden,
  'visual-link': visualGolden,
  'visual-source': visualGolden,
  'visual-upload': visualGolden,
  'visual-verify': visualGolden,
  'override-trial': overrideTrial,
  Example: example,
  Empty: empty,
  Issue: issue,
  'multi-output': multiOutput,
  'large-batch': largeBatch,
  'catalog-refresh': catalogRefresh,
  'save-location': saveLocation,
  'assistant-batch': assistantBatch,
};
const browser = await chromium.launch();
const results = [];

try {
  for (const fixture of cases) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(() => {
      Object.defineProperty(window, 'showSaveFilePicker', { configurable: true, value: undefined });
    });
    await context.route(/^https?:\/\//, (route) => route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    const network = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('request', (request) => {
      if (/^https?:/.test(request.url())) network.push(request.url());
    });
    const exercise = fixture.exercise ?? fixture.scenario;
    const run = exercises[exercise];

    try {
      assert.ok(run, `Unknown exercise ${exercise}`);
      const clockStart = Date.UTC(2026, 10, 27, 9);
      await page.clock.install({ time: clockStart });
      await page.clock.pauseAt(clockStart + 100);
      await page.goto(pathToFileURL(artifact).href);
      await controls(page).button(fixture.scenario).click();
      // Legacy fixtures exercise the alternate single-screen layout.
      await controls(page).button('Run setup').click();
      await controls(page).button('Single screen').click();
      await controls(page).button('Run').click();
      await run(page, fixture);
      assert.deepEqual(network, [], 'No external HTTP requests');
      assert.deepEqual(errors, [], 'No browser errors');
      results.push({ id: fixture.id, outcome: 'passed' });
      console.log(`PASS ${fixture.id} ${exercise}`);
    } catch (error) {
      results.push({ id: fixture.id, outcome: 'failed', message: error.message });
      console.error(`FAIL ${fixture.id} ${exercise}\n${error.stack}`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}

const summary = {
  artifact: 'AI Inspect - Design Review.html',
  sha256: artifactSha256,
  browser: browser.version(),
  results,
};
if (process.env.AI_INSPECT_GOLDEN_REPORT) {
  await writeFile(process.env.AI_INSPECT_GOLDEN_REPORT, `${JSON.stringify(summary, null, 2)}\n`);
}
console.log(
  `${results.filter((result) => result.outcome === 'passed').length}/${cases.length} golden cases passed · SHA256 ${artifactSha256}`,
);
assert.equal(results.length, cases.length);
assert.ok(
  results.every((result) => result.outcome === 'passed'),
  'Golden cases must all pass',
);
