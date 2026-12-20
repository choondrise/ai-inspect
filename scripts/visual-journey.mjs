import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
export async function visualJourney(browser, scan) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  await page.addInitScript({ path: 'node_modules/axe-core/axe.min.js' });
  await page.goto(pathToFileURL('AI Inspect - Design Review.html').href);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const click = (name) => button(name).click();
  await click('Visual');
  await scan(page, 'Visual processing');
  const view = page.locator('.vp-view');
  const panel = page.locator('.vp aside');
  const before = await panel.boundingBox();
  await button('Resize instructions').press('ArrowLeft');
  const after = await panel.boundingBox();
  const box = await view.boundingBox();
  assert.ok(after.width > before.width && Math.abs(box.x + box.width - after.x) < 1);
  await click('Row 2');
  await page.locator('.vp-target').getByText('A2:E2').waitFor();
  await click('Column C');
  await page.locator('.vp-target').getByText('C1:C10').waitFor();
  await click('Report.docx');
  const phrase = await page
    .locator('.vp-paper p')
    .nth(1)
    .locator('.vp-field > span')
    .evaluate((el) => {
      const range = document.createRange();
      range.setStart(el.firstChild, 4);
      range.setEnd(el.firstChild, 14);
      const rect = range.getBoundingClientRect();
      return { start: rect.left, end: rect.right, y: rect.y + rect.height / 2 };
    });
  await page.mouse.move(phrase.start, phrase.y);
  await page.mouse.down();
  await page.mouse.move(phrase.end, phrase.y, { steps: 10 });
  await page.mouse.up();
  assert.equal(await page.locator('.vp-target').textContent(), 'Report.docx · inspection');
  await click('I. Marin');
  await click('Select source');
  await click('Progress.xlsx');
  await button('Progress · B2 Foundations').dragTo(button('Progress · D4 15'));
  await button('Remove Progress.xlsx · Progress · B2:D4').waitFor();
  await page.locator('.vp textarea').fill('Use the selected items');
  await click('Add instruction');
  await page.locator('.vp-rule').last().locator('button').first().click();
  await page.locator('[data-picked=true]').getByText('I. Marin').waitFor();
  await click('Save changes');
  await click('Start processing');
  await page.locator('.vp .activity li').first().waitFor();
  await scan(page, 'Processing activity');
  await click('Cancel');
  await click('Start processing');
  await button('Approve results').waitFor();
  await scan(page, 'Verify documents');
  assert.ok(await button('Download results').isDisabled());
  await click('Original');
  await page.locator('.vp-paper').getByText('55%').waitFor();
  await click('Processed');
  await click('Approve results');
  await click('Download results');
  await click('Request corrections');
  await click('Delete instruction 3');
  await click('Start processing');
  await button('Approve results').waitFor();
  assert.ok(await button('Download results').isDisabled());
  await click('Issue');
  assert.ok(await button('Start processing').isDisabled());
  await click('Choose source');
  await click('Progress · E10 N/A');
  await click('Save changes');
  await click('Empty');
  await click('Upload example documents');
  await button('Progress.xlsx').waitFor();
  await click('Progress · B2 Foundations');
  await page.locator('.vp textarea').fill('Compare areas');
  await click('Select source');
  await click('Add documents');
  await scan(page, 'Add documents');
  const choose = page.locator('.vp-dialog input');
  const upload = (name) => ({
    name,
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('synthetic'),
  });
  await choose.setInputFiles(upload('invalid.txt'));
  await page.locator('.vp-dialog [role=alert]').waitFor();
  await choose.setInputFiles([upload('Progress.xlsx'), upload('Extra.docx')]);
  await button('Progress (2).xlsx').waitFor();
  await click('Progress · B2 Foundations');
  await button('Remove Progress (2).xlsx · Progress · B2').waitFor();
  assert.equal(await page.locator('.vp textarea').inputValue(), 'Compare areas');
  await click('Add instruction');
  await click('Remove Progress (2).xlsx');
  await page.getByRole('dialog').getByText('Compare areas').waitFor();
  await click('Cancel');
  await click('Remove Progress (2).xlsx');
  await click('Remove document');
  assert.equal(await page.locator('.vp-rule').count(), 0);
  await click('Add documents');
  await page.getByRole('dialog').getByRole('button', { name: 'Notes.docx' }).click();
  await click('Cancel');
  for (const name of ['Progress.xlsx', 'Extra.docx', 'Report.docx']) {
    await click('Remove ' + name);
    await click('Remove document');
  }
  await button('Upload example documents').waitFor();
  assert.deepEqual(errors, []);
  await page.close();
}
