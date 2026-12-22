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
  assert.equal(await button('Classic view').count(), 0);
  assert.equal(await button('Try guided view').count(), 0);
  await click('Progress · B2 Foundations');
  await click('Add instruction');
  await page.locator('.guide [role=alert]').waitFor();
  await click('Select source');
  await click('Progress · E10 N/A');
  const field = page.locator('#guide-text');
  await field.fill('Use ');
  const source = page.locator('.guide-source button').first();
  await source.dragTo(field);
  const reference = '[Progress.xlsx · Progress · E10]';
  assert.equal(await field.textContent(), 'Use ' + reference);
  assert.equal(await page.locator('.reference-editor mark').textContent(), reference);
  await page.keyboard.insertText(' now');
  assert.equal(await field.textContent(), 'Use ' + reference + ' now');
  for (const offset of [0, 4]) {
    const sentence = 'Use this value';
    await field.fill(sentence);
    const point = await field.evaluate((root, index) => {
      const range = document.createRange();
      range.setStart(
        Array.from(root.childNodes).find((node) => node.textContent),
        index,
      );
      range.collapse(true);
      const rect = range.getBoundingClientRect();
      return { x: rect.left + 1, y: rect.top + rect.height / 2 };
    }, offset);
    await source.hover();
    await page.mouse.down();
    await page.mouse.move(point.x, point.y, { steps: 10 });
    await page.mouse.move(point.x, point.y);
    await page.mouse.up();
    await page.keyboard.insertText('!');
    assert.equal(
      await field.textContent(),
      sentence.slice(0, offset) + reference + '!' + sentence.slice(offset),
    );
    assert.equal(await field.locator('mark').textContent(), reference);
  }
  await field.fill('First line\nSecond line ');
  await source.dragTo(field, { targetPosition: { x: 200, y: 72 } });
  await page.keyboard.insertText('!');
  assert.equal(await field.textContent(), 'First line\nSecond line ' + reference + '!');
  await field.fill('Prepisi instrukciju iz ' + reference);
  const mark = field.locator('mark');
  const style = await mark.evaluate((node) => {
    const css = getComputedStyle(node);
    return {
      family: css.fontFamily,
      weight: css.fontWeight,
      rounded: parseFloat(css.borderRadius) > 0,
      underline: css.textDecorationLine,
      border: css.borderBottomWidth,
      lines: node.getClientRects().length,
      distinct: css.fontFamily !== getComputedStyle(node.parentElement).fontFamily,
    };
  });
  assert.match(style.family, /monospace/);
  assert.equal(style.weight, '700');
  assert.ok(style.rounded && style.distinct && style.lines >= 2);
  assert.equal(style.underline, 'none');
  assert.equal(style.border, '0px');
  await field.press('Control+End');
  await page.keyboard.insertText(' danas');
  assert.equal(await mark.textContent(), reference);
  assert.equal(await field.textContent(), 'Prepisi instrukciju iz ' + reference + ' danas');
  await field.fill('Copy ');
  await source.press('Enter');
  assert.equal(await field.textContent(), 'Copy ' + reference + ' ');
  await scan(page, 'Linked instruction');
  await click('Add instruction');
  assert.equal(await page.locator('.guide-list mark').textContent(), reference);
  await page.locator('.guide-list .vp-rule').last().locator('button').first().click();
  await click('Remove Progress.xlsx · Progress · E10');
  assert.equal((await field.textContent()).trim(), 'Copy');
  await click('Discard');
  await click('Delete instruction 3');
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
  await page.locator('#guide-text').fill('Use the selected items');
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
  assert.ok(await button('Download all').isDisabled());
  await click('Original');
  await page.locator('.vp-paper').getByText('55%').waitFor();
  await click('Processed');
  await click('Approve results');
  await click('Rename Progress.xlsx');
  const stem = page.getByRole('textbox', { name: 'File name' });
  await stem.fill('Approved progress');
  await stem.press('Enter');
  await button('Approved progress.xlsx').waitFor();
  await click('Rename Report.docx');
  await stem.press('Escape');
  await click('Download Approved progress.xlsx');
  assert.equal(await page.locator('.tx li').count(), 1);
  await click('Stop');
  await click('Restart');
  await click('Stop');
  await click('Download all');
  assert.equal(await page.locator('.tx li').count(), 2);
  await click('Stop');
  await click('Request corrections');
  await click('Delete instruction 3');
  await click('Start processing');
  await button('Approve results').waitFor();
  assert.ok(await button('Download all').isDisabled());
  await click('Issue');
  assert.ok(await button('Save answer').isDisabled());
  await scan(page, 'Codex question');
  await click('Report percentage Report.docx · 55%');
  await page.locator('[data-picked=true]').getByText('55%').waitFor();
  await click('Overall progress Progress.xlsx · Progress · E10');
  assert.equal(await button('Progress · E10 N/A').getAttribute('aria-pressed'), 'true');
  await click('160 planned, 112 checked Progress.xlsx · Progress · C10:D10');
  assert.equal(await button('Progress · C10 160').getAttribute('aria-pressed'), 'true');
  assert.equal(await button('Progress · D10 112').getAttribute('aria-pressed'), 'true');
  await page.getByLabel('Use E10 after calculation').press('Space');
  await page.getByLabel('Use E10 after calculation').press('ArrowDown');
  assert.ok(await page.getByLabel('Calculate from the totals').isChecked());
  await click('Save answer');
  await page
    .locator('.vp-rule')
    .last()
    .getByText(/Divide checked/)
    .waitFor();
  assert.ok(await button('Start processing').isEnabled());
  await click('Example');
  await click('Issue');
  await page.getByLabel('Write my own instructions').check();
  await click('Save answer');
  await page.locator('.guide [role=alert]').waitFor();
  await field.fill('Round to a whole percent.');
  await page.getByLabel('Use E10 after calculation').check();
  await page.getByLabel('Write my own instructions').check();
  assert.equal(await field.textContent(), 'Round to a whole percent.');
  await click('Choose source');
  assert.ok(await button('Save answer').isDisabled());
  await click('Progress · E10 N/A');
  await source.click();
  await scan(page, 'Manual clarification');
  await click('Save answer');
  assert.equal(await page.locator('.guide-list mark').textContent(), reference);
  assert.ok(await button('Start processing').isEnabled());
  await click('Example');
  await click('Issue');
  await click('Preview two questions');
  assert.ok(await button('Previous question').isDisabled());
  await click('Next question');
  assert.ok(await button('Next question').isDisabled());
  await page.getByLabel('Write my own instructions').check();
  await field.fill('Show two decimals.');
  await click('Choose source');
  await click('Progress · C10 160');
  await source.click();
  const draft = await field.textContent();
  assert.match(draft, /C10/);
  await click('Previous question');
  assert.ok(await button('Save all answers').isDisabled());
  await page.getByLabel('Use E10 after calculation').check();
  await click('Next question');
  assert.equal(await field.textContent(), draft);
  assert.equal(await field.locator('mark').count(), 1);
  await scan(page, 'Multiple clarification questions');
  await click('Previous question');
  assert.ok(await page.getByLabel('Use E10 after calculation').isChecked());
  await click('Save all answers');
  await page
    .locator('.vp-rule')
    .first()
    .getByText(/Show two decimals/)
    .waitFor();
  await page
    .locator('.vp-rule')
    .last()
    .getByText(/Copy the updated/)
    .waitFor();
  assert.ok(await button('Start processing').isEnabled());
  await click('Empty');
  await click('Upload example documents');
  await button('Progress.xlsx').waitFor();
  await click('Progress · B2 Foundations');
  await page.locator('#guide-text').fill('Compare areas');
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
  assert.equal(await page.locator('#guide-text').textContent(), 'Compare areas');
  await click('Add instruction');
  await click('Remove Progress (2).xlsx');
  await page.getByRole('dialog').getByText('Compare areas').waitFor();
  await click('Cancel');
  await click('Remove Progress (2).xlsx');
  await click('Remove document');
  assert.equal(await page.locator('.vp-rule').count(), 0);
  await click('Add documents');
  await page.getByRole('dialog').getByRole('button', { name: 'Notes.docx' }).click();
  await click('Stop');
  for (const name of ['Progress.xlsx', 'Extra.docx', 'Report.docx']) {
    await click('Remove ' + name);
    await click('Remove document');
  }
  await button('Upload example documents').waitFor();
  assert.deepEqual(errors, []);
  await page.close();
}
