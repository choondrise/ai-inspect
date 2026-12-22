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
    let sending = false;
    const saves = [];
    globalThis.visualSaves = () => saves;
    let finish,
      downloads = 0,
      attempt = 0,
      lastAnswer = '',
      discarded = 0;
    ipcMain.handle('desktop:command', (_event, { action, operation: op }) => {
      if (action === 'catalog')
        return { connection: 'online', catalog: [], visualPreviewSupported: true, authoring: true };
      if (action === 'status')
        return {
          status: {
            stage: sending ? 'uploading' : 'downloading',
            transfer: {
              state: 'running',
              down: !sending,
              files: [
                {
                  name: sending ? 'input.xlsx' : 'Final.xlsx',
                  size: 1000000,
                  bytes: 400000,
                  phase: 'sending',
                },
              ],
            },
          },
        };
      if (action === 'stop') {
        finish({ error: 'Download stopped.' });
        return {};
      }
      if (action === 'workflow') {
        switch (op.kind) {
          case 'visualPick':
            if (picked)
              return {
                visualFiles: [
                  file('fixed'),
                  { id: 'word', name: 'Memo.docx', format: 'sfdt', bytes: 1024 },
                ],
              };
            picked = true;
            sending = true;
            return new Promise((resolve) => {
              globalThis.finishPick = () => {
                sending = false;
                resolve({
                  visualFiles: ['input', 'two', 'three'].map(file),
                  visualFailures: [
                    { name: 'bad.xlsx', reason: 'invalid' },
                    { name: 'large.xlsx', reason: 'previewLimit' },
                  ],
                });
              };
            });
          case 'visualPreview':
            if (op.id === 'word')
              return {
                id: 'word',
                name: 'Memo.docx',
                preview: {
                  format: 'sfdt',
                  data: JSON.stringify({
                    sections: [
                      {
                        sectionFormat: {
                          pageWidth: 612,
                          pageHeight: 792,
                          leftMargin: 72,
                          rightMargin: 72,
                          topMargin: 72,
                          bottomMargin: 72,
                        },
                        blocks: [
                          { inlines: [{ text: 'First: Check [37]' }] },
                          { inlines: [{ text: 'Second: Check [37]' }] },
                        ],
                      },
                    ],
                  }),
                },
              };
            return preview(
              op.id,
              op.id === 'result' ? 'Approved' : op.id === 'input' ? 'Pending' : op.id,
            );
          case 'visualDiscard':
            discarded += op.files.length;
            return {};
          case 'visualRun': {
            if (!op.parent) {
              const [rule] = JSON.parse(op.message.split('\n').at(-1));
              if (
                discarded ||
                rule.sources.length !== 1 ||
                rule.sources[0].range !== 'B1' ||
                rule.target.range !== 'A1' ||
                !rule.instruction.includes('[source 1]') ||
                op.message.includes('input.xlsx')
              )
                throw Error('Incorrect selection or session discarded');
              return {
                execution: {
                  id: 'job',
                  question: 'first',
                  summary: 'Two questions',
                  outputs: [],
                  questions: [
                    {
                      prompt: 'Which status?',
                      instructionIndex: 0,
                      options: ['Approved', 'Pending'],
                    },
                    {
                      prompt: 'What about the second cell?',
                      instructionIndex: 0,
                      options: [],
                      issues: [
                        { file: 'input_02.xlsx', sheet: 'Details', cell: 'A1' },
                        { file: 'input_02.xlsx', sheet: 'Totals', cell: 'B1' },
                        { file: 'input_03.xlsx', sheet: 'Totals', cell: 'B1' },
                        { file: 'input_05.docx', quote: 'Check [37]', occurrence: 2 },
                      ],
                    },
                  ],
                },
              };
            }
            if (op.parent !== 'job') throw Error('Missing parent');
            if (op.questionId === 'first') {
              const { answers } = JSON.parse(op.message);
              if (
                answers.length !== 2 ||
                answers[0].answer !== 'Approved' ||
                answers[1].answer !== 'Keep [source 1]' ||
                answers[1].sources[0].range !== 'B1'
              )
                throw Error('Misbound response');
              if (!attempt++) {
                lastAnswer = op.message;
                return { error: 'Connection failed.', retryClarification: true };
              }
              if (lastAnswer !== op.message) throw Error('Retry changed answers');
              return {
                execution: {
                  id: 'job',
                  question: 'second',
                  summary: 'Confirm the status.',
                  outputs: [],
                },
              };
            }
            if (op.questionId !== 'second' || op.message !== 'Yes')
              throw Error('Plain reply missing');
            return {
              execution: { id: 'job', summary: 'Reviewed', outputs: ['result.xlsx'] },
              visualFiles: [file('result')],
            };
          }
          case 'download':
            saves.push([op.names, op.index ?? null]);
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
  await page.getByRole('progressbar', { name: 'Upload' }).waitFor();
  await click('Hide file details');
  await click('Show file details');
  await app.evaluate(() => globalThis.finishPick());
  const grid = page.locator('[data-preview-ready=true] .e-spreadsheet .e-sheet-content .e-cell');
  await page.getByText('bad.xlsx').waitFor();
  await page.getByText('large.xlsx').waitFor();
  await page.getByText(/fewer sheets/).waitFor();
  assert.equal(await page.locator('.vp-tab').count(), 3);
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
  assert.equal(await draft.textContent(), 'Set this to Approved.');
  await grid.nth(1).click();
  const chip = page.locator('.guide-source button').first();
  await chip.dragTo(draft);
  assert.match(await draft.locator('mark').innerText(), /B1/);
  await click('Remove input.xlsx · Totals · B1');
  await click('Select source');
  await grid.nth(1).click();
  await chip.press('Enter');
  await click('Add instruction');
  await back('Authoring');
  await click('Start processing');
  await button('Next question').waitFor();
  await click('Source 1 input.xlsx · Totals · B1');
  const selected = async (cell) =>
    page.waitForFunction(
      (value) =>
        document
          .querySelector('[data-preview-ready=true] .e-spreadsheet')
          ?.ej2_instances[0].getActiveSheet()
          .selectedRange.startsWith(value),
      cell,
    );
  await selected('B1');
  await click('Change here input.xlsx · Totals · A1');
  await selected('A1');
  await click('Next question');
  assert.equal(await page.locator('.clarify-locations button').count(), 3);
  await click('Issue 1 two.xlsx · Details · A1');
  await expectCell('Other');
  await selected('A1');
  await click('Issue 2 three.xlsx · Totals · B1');
  await expectCell('three');
  await selected('B1');
  await click('Issue 3 Memo.docx · Check [37]');
  await page.waitForFunction(() => {
    const editor = document.querySelector('[data-preview-ready=true] [id^="visual-word-"]')
      ?.ej2_instances?.[0];
    return (
      editor?.selection?.text === 'Check [37]' && editor.selection.startOffset.startsWith('0;1;')
    );
  });
  await click('Issue 1 two.xlsx · Details · A1');
  await expectCell('Other');
  await click('input.xlsx');
  await expectCell('Pending');
  await draft.fill('Keep ');
  await click('Choose source');
  await grid.nth(1).click();
  await chip.press('Enter');
  await back('Workflows');
  await click('Previous question');
  assert.ok(await button('Send and continue').isDisabled());
  await page.getByLabel('Approved', { exact: true }).check();
  await click('Next question');
  assert.match(await draft.textContent(), /Keep .*B1/);
  await click('Send and continue');
  await click('Retry answers');
  await page.getByText('Confirm the status.').waitFor();
  await draft.fill('Yes');
  await click('Send and continue');
  await button('Rename result.xlsx').waitFor();
  assert.ok(await button('Download result.xlsx').isDisabled());
  await click('Rename result.xlsx');
  const stem = page.getByRole('textbox', { name: 'File name' });
  await stem.fill('../bad');
  await stem.press('Enter');
  await page.getByText('Enter a valid file name.').waitFor();
  await stem.fill('Final');
  await stem.press('Enter');
  await button('Final.xlsx').waitFor();
  await click('Approve results');
  await back('Workflows');
  await click('Download Final.xlsx');
  await page.getByRole('progressbar', { name: 'Download' }).waitFor();
  await button('Stop').waitFor();
  assert.equal(await grid.first().innerText(), 'Approved');
  assert.ok(await button('Downloading…').isDisabled());
  const previousSize = await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    const size = win.getContentSize();
    win.setContentSize(720, 500);
    return size;
  });
  await page.waitForFunction(() => window.innerWidth <= 720);
  assert.ok(
    await button('Downloading…').evaluate((el) => {
      const text = Array.from(el.childNodes).find(
        (n) => n.nodeType === window.Node.TEXT_NODE && n.textContent.includes('Downloading'),
      );
      const range = document.createRange();
      range.selectNodeContents(text);
      return range.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth;
    }),
  );
  await app.evaluate(
    ({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setContentSize(...size),
    previousSize,
  );
  await click('Stop');
  await page.getByText('Download stopped.', { exact: true }).waitFor();
  await click('Download all');
  await page.getByText('Document saved.', { exact: true }).waitFor();
  assert.deepEqual(await app.evaluate(() => globalThis.visualSaves()), [
    [['Final.xlsx'], 0],
    [['Final.xlsx'], null],
  ]);
  await click('New visual processing');
  await click('Cancel');
  assert.ok(await button('Download all').isEnabled());
  await click('New visual processing');
  await click('Start new');
  await button('Add documents').waitFor();
  assert.equal(await page.locator('.e-spreadsheet').count(), 0);
  assert.equal(await app.evaluate(() => globalThis.visualDiscarded()), 5);
  console.log('Visual session navigation, optional source, download stop/retry and reset passed.');
}
