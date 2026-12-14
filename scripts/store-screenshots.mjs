import { _electron as electron } from 'playwright';
import { PNG } from 'pngjs';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { practiceServer } from './practice-server.mjs';
import { withWelcomeProfile } from './welcome.mjs';

// The same disposable profile and TLS fixture as the destructive catalog tests.
// No existing settings, real server, installed customer data or network login.
async function capture(hr) {
  await withWelcomeProfile(async (_, profile) => {
    const { server, state, config } = await practiceServer(profile);
    let app;
    try {
      const out = join('dist', 'screenshots', hr ? 'hr' : 'en');
      await mkdir(out, { recursive: true });
      const connection = join(profile, 'practice.json');
      await writeFile(connection, JSON.stringify(config), { mode: 0o600 });
      const project = state.projects[0];
      project.name = hr ? 'Tjedni izvještaj' : 'Weekly inspection report';
      project.description = hr
        ? 'Ažurirajte Word izvještaj podacima iz Excel radne knjige.'
        : 'Update the previous Word report with progress from an Excel workbook.';
      const notes = state.saved[0];
      notes.name = hr ? 'Bilješke sa sastanka' : 'Meeting notes';
      notes.description = hr
        ? 'Grupirajte dogovorene zadatke prema odgovornoj osobi.'
        : 'Group action items by the person responsible.';
      notes.iconColor = 'Green';
      const entry = process.platform === 'linux' ? 'scripts/launch-test.cjs' : '.';
      app = await electron.launch({ args: ['--lang=en-US', '--user-data-dir=' + profile, entry] });
      await app.evaluate(({ dialog }, file) => {
        dialog.showOpenDialog = async () => ({ filePaths: [file], canceled: false });
      }, connection);
      const page = await app.firstWindow();
      page.setDefaultTimeout(15000);
      await page.setViewportSize({ width: 1600, height: 900 });
      const button = (name) => page.getByRole('button', { name, exact: true });
      async function shot(name) {
        await page.mouse.move(1, 1);
        await page.evaluate(async () => {
          await document.fonts.ready;
        });
        const data = await page.screenshot({
          path: join(out, name + '.png'),
          animations: 'disabled',
          scale: 'css',
        });
        const { width, height } = PNG.sync.read(data);
        assert.equal(width, 1600);
        assert.equal(height, 900);
      }
      await button('Configure connection').waitFor();
      if (hr) await button('Hrvatski').click();
      const connect = button(hr ? 'Postavi vezu' : 'Configure connection');
      await connect.waitFor();
      await shot('welcome');
      await connect.click();
      await page.locator('.tour-skip').click();
      const run = button((hr ? 'Pokreni ' : 'Run ') + project.name);
      await run.waitFor();
      await shot('workflows');
      await run.click();
      await button(hr ? 'Provjeri podatke o pokretanju' : 'Review run details').waitFor();
      await shot('inputs');
      await button(hr ? 'Izrada' : 'Authoring').click();
      await page
        .locator('textarea')
        .fill(
          hr
            ? 'Iz bilješki sa sastanka izdvoji zadatke i rokove. Grupiraj ih po odgovornoj osobi.'
            : 'Extract the tasks and deadlines from my meeting notes. Group them by the person responsible.',
        );
      await shot('authoring');
      assert.deepEqual(state.requests, []);
    } finally {
      server.close();
      await app?.close();
    }
  });
}
await capture(false);
await capture(true);
