import { _electron as electron } from 'playwright';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { practiceServer } from './practice-server.mjs';
import { withWelcomeProfile } from './welcome.mjs';

async function journey(app, connection, state) {
  const page = await app.firstWindow();
  page.setDefaultTimeout(10000);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const click = (name) => button(name).click();
  await page.getByText('Welcome to AI Inspect').waitFor();
  await app.evaluate(({ dialog }, file) => {
    dialog.showOpenDialog = async () => ({ filePaths: [file], canceled: false });
  }, connection);
  await click('Configure connection');
  await click('Skip');
  await click('Edit Practice notes');
  await click('Delete workflow');
  const confirmation = page.getByRole('dialog', { name: 'Delete workflow?' });
  await confirmation.getByText('“Practice notes”', { exact: true }).waitFor();
  await confirmation.getByText(/removed for everyone on this server/).waitFor();
  await click('Cancel');
  await page.getByRole('dialog', { name: 'Edit workflow' }).waitFor();
  assert.deepEqual(state.requests, []);
  await click('Delete workflow');
  await click('Delete');
  await page.getByText('Server busy or request changed. Refresh workflows.').waitFor();
  await button('Run Practice notes').waitFor();
  assert.equal(state.saved.length, 1);
  await click('Edit Practice notes');
  await click('Delete workflow');
  await click('Delete');
  await button('Run Practice notes').waitFor({ state: 'detached' });
  assert.equal(state.saved.length, 0);
  state.projects[0].name = 'Updated report';
  await click('Refresh workflows');
  await click('Edit Updated report');
  await click('Delete workflow');
  await confirmation.getByText('“Updated report”', { exact: true }).waitFor();
  await click('Delete');
  await page.getByRole('heading', { name: 'No workflows available.' }).waitFor();
  assert.deepEqual(state.projects, []);
  const saved = ['DELETE', '/v1/workflows/60d49e17-8d85-49db-8534-99d7cbc68d76?version=3'];
  assert.deepEqual(state.requests, [saved, saved, ['DELETE', '/v1/inspections/WE_KR']]);
  console.log(
    'Confirmed saved and built-in workflow deletion, cancellation, conflict and refresh.',
  );
}

await withWelcomeProfile(async (_, profile) => {
  const { server, state, config } = await practiceServer(profile);
  let app;
  try {
    const connection = join(profile, 'practice.json');
    await writeFile(connection, JSON.stringify(config), { mode: 0o600 });
    const entry = process.platform === 'linux' ? 'scripts/launch-test.cjs' : '.';
    app = await electron.launch({ args: ['--lang=en-US', '--user-data-dir=' + profile, entry] });
    await journey(app, connection, state);
  } finally {
    server.close();
    await app?.close();
  }
});
