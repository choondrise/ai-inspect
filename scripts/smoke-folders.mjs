import { _electron as electron } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { practiceServer } from './practice-server.mjs';
import { withWelcomeProfile } from './welcome.mjs';

await withWelcomeProfile(async (_, profile) => {
  const { server, state, config } = await practiceServer(profile);
  state.saved[0].inputs.push({ name: 'second.txt' });
  let app, page;
  const launch = async () => {
    app = await electron.launch({
      args: [
        '--lang=en-US',
        '--user-data-dir=' + profile,
        process.platform === 'linux' ? 'scripts/launch-test.cjs' : '.',
      ],
    });
    page = await app.firstWindow();
    page.setDefaultTimeout(12000);
  };
  const button = (name) => page.getByRole('button', { name, exact: true });
  const click = (name) => button(name).click();
  const select = async (name) =>
    app.evaluate(
      ({ dialog }, path) => {
        dialog.showOpenDialog = async () => ({ filePaths: path ? [path] : [], canceled: !path });
      },
      name ? join(profile, name) : '',
    );
  const first = 'Input 1 · source.txt',
    second = 'Input 2 · second.txt';
  const verify = async () => {
    await button(first).filter({ hasText: 'first.txt' }).waitFor();
    await button(second).filter({ hasText: 'second.txt' }).waitFor();
  };
  try {
    await writeFile(join(profile, 'config.json'), JSON.stringify(config), { mode: 0o600 });
    for (const dir of ['first', 'second']) {
      await mkdir(join(profile, dir));
      await writeFile(join(profile, dir, dir + '.txt'), dir);
    }
    await launch();
    await page.getByText('Welcome to AI Inspect').waitFor();
    await select('config.json');
    await click('Configure connection');
    await click('Skip');
    await click('Run Practice notes');
    await click('Use saved folder');
    await select('second');
    await click('Choose folder · ' + second);
    await button(second).filter({ hasText: 'second.txt' }).waitFor();
    assert.ok(await button('Find latest files').isDisabled());
    await click('Choose folder · ' + first);
    await page.getByText(/Use different folders/).waitFor();
    await select('first');
    await click('Choose folder · ' + first);
    await verify();
    await select('');
    await click('Choose folder · ' + second);
    await click('Review run details');
    await page.getByRole('list', { name: 'Input files' }).getByText('first.txt').waitFor();
    await app.close();
    await launch();
    await click('Run Practice notes');
    await click('Use saved folder');
    await click('Find latest files');
    await verify();
    assert.deepEqual(state.requests, []);
    console.log(
      'Verified independent same-type inputs, duplicate rejection, cancellation, confirmation and restart.',
    );
  } finally {
    server.close();
    await app?.close();
  }
});
