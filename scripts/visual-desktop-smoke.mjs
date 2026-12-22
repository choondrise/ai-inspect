import assert from 'node:assert/strict';

// Only in the disposable smoke profile, after testing the real bridge. Hold
// downloads open so stopping and retrying are deterministic on fast machines.
export async function visualDesktopSmoke(app, page) {
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('desktop:command');
    const file = (id) => ({ id, name: id + '.xlsx', format: 'spreadsheet', bytes: 256 });
    let picked = false;
    const preview = (id, value) => ({
      id,
      name: id + '.xlsx',
      preview: {
        format: 'spreadsheet',
        data: JSON.stringify({
          Workbook: {
            sheets: [
              {
                name: 'Totals',
                usedRange: { colIndex: 1, rowIndex: 0 },
                rows: [{ cells: [{ value }, { value: 'Source' }] }],
              },
              {
                name: 'Details',
                usedRange: { colIndex: 0, rowIndex: 0 },
                rows: [{ cells: [{ value: 'Other' }] }],
              },
            ],
          },
        }),
      },
    });
    let finish,
      downloads = 0,
      discarded = 0;
    ipcMain.handle('desktop:command', (_event, { action, operation: op }) => {
      if (action === 'catalog')
        return { connection: 'online', catalog: [], visualPreviewSupported: true, authoring: true };
      if (action === 'status') return { status: { stage: 'downloading' } };
      if (action === 'stop') {
        finish({ error: 'Download stopped.' });
        return {};
      }
      if (action === 'workflow') {
        switch (op.kind) {
          case 'visualPick':
            if (picked) return { visualFiles: [file('fixed')] };
            picked = true;
            return {
              visualFiles: ['input', 'two', 'three'].map(file),
              visualFailures: [{ name: 'bad.xlsx', reason: 'invalid' }],
            };
          case 'visualPreview':
            return preview(
              op.id,
              op.id === 'result' ? 'Approved' : op.id === 'input' ? 'Pending' : op.id,
            );
          case 'visualDiscard':
            discarded += op.files.length;
            return {};
          case 'visualRun': {
            const [rule] = JSON.parse(op.message.split('\n').at(-1));
            if (discarded || rule.sources.length || rule.target.range !== 'A1')
              throw Error('Incorrect selection or session discarded');
            return {
              execution: { id: 'job', summary: 'Reviewed', outputs: ['result.xlsx'] },
              visualFiles: [file('result')],
            };
          }
          case 'download':
            return ++downloads === 1
              ? new Promise((resolve) => {
                  finish = resolve;
                })
              : { notice: 'Document saved.' };
        }
      }
      return {};
    });
    globalThis.visualDiscarded = () => discarded;
  });
  await page.reload();
  page.setDefaultTimeout(15000);
  await page.addLocatorHandler(page.locator('.sf-license-validation-close'), async (close) =>
    close.click(),
  );
  const button = (name) => page.getByRole('button', { name, exact: true });
  const click = (name) => button(name).click();
  const back = async (name) => {
    await page.locator('.app-nav').getByRole('button', { name, exact: true }).click();
    await click('Visual processing');
  };
  await click('Visual processing');
  await click('Add documents');
  const grid = page.locator('[data-preview-ready=true] .e-spreadsheet .e-sheet-content .e-cell');
  await page.getByText('bad.xlsx').waitFor();
  await click('Choose files again');
  const expectCell = async (value) =>
    page.waitForFunction(
      (v) =>
        document.querySelector('[data-preview-ready=true] .e-sheet-content .e-cell')
          ?.textContent === v,
      value,
    );
  await expectCell('fixed');
  await click('input.xlsx');
  await expectCell('Pending');
  await grid.first().hover();
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -120);
  await page.keyboard.up('Control');
  await page.getByText('125%', { exact: true }).waitFor();
  await click('Zoom in');
  await grid.nth(4).click();
  await page.locator('.vp-target').getByText(/E1/).waitFor();
  const viewId = () => page.locator('[data-preview-ready=true] .e-spreadsheet').getAttribute('id');
  const before = await viewId();
  await click('two.xlsx');
  await expectCell('two');
  await click('input.xlsx');
  await expectCell('Pending');
  assert.equal(await viewId(), before);
  for (const name of ['two', 'three', 'fixed']) {
    await click(name + '.xlsx');
    await expectCell(name);
  }
  assert.equal(await page.locator('.visual-document').count(), 3);
  await click('input.xlsx');
  await expectCell('Pending');
  assert.notEqual(await viewId(), before);
  await page.getByText('150%', { exact: true }).waitFor();
  await page.waitForFunction(() =>
    document
      .querySelector('[data-preview-ready=true] .e-spreadsheet')
      .ej2_instances[0].getActiveSheet()
      .selectedRange.startsWith('E1'),
  );
  const box = await page.locator('[data-preview-ready=true]').boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(x - 100, y - 100, { steps: 5 });
  await page.mouse.up({ button: 'middle' });
  await page.waitForFunction(() => {
    const grid = document.querySelector('[data-preview-ready=true] .e-spreadsheet')
      .ej2_instances[0];
    return (
      grid.getMainContent().parentElement.scrollTop > 0 && grid.getScrollElement().scrollLeft > 0
    );
  });
  assert.match(await page.locator('.vp-target').innerText(), /E1/);
  await page.mouse.move(x, y);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(x + 140, y + 140, { steps: 5 });
  await page.mouse.up({ button: 'middle' });
  await click('Reset zoom to 100%');
  await grid.first().click();
  const draft = page.getByRole('textbox', { name: 'What should happen?' });
  await draft.fill('Set this to Approved.');
  await click('Select source');
  await back('Workflows');
  await button('Cancel source selection').waitFor();
  assert.equal(await draft.inputValue(), 'Set this to Approved.');
  await grid.nth(1).click();
  await page.getByRole('button', { name: /From input.xlsx.*B1/ }).click();
  await click('Add instruction');
  await back('Authoring');
  await click('Start processing');
  await click('Approve results');
  await back('Workflows');
  await click('Download results');
  await button('Stop').waitFor();
  assert.equal(await grid.first().innerText(), 'Approved');
  assert.ok(await button('Download results').isDisabled());
  await click('Stop');
  await page.getByText('Download stopped.', { exact: true }).waitFor();
  await click('Download results');
  await page.getByText('Document saved.', { exact: true }).waitFor();
  await click('New visual processing');
  await click('Cancel');
  assert.ok(await button('Download results').isEnabled());
  await click('New visual processing');
  await click('Start new');
  await button('Add documents').waitFor();
  assert.equal(await page.locator('.e-spreadsheet').count(), 0);
  assert.equal(await app.evaluate(() => globalThis.visualDiscarded()), 4);
  console.log('Visual session navigation, optional source, download stop/retry and reset passed.');
}
