import { _electron as electron } from 'playwright';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:https';
import { join } from 'node:path';
import { withWelcomeProfile } from './welcome.mjs';

// This journey never accepts an external installation file or endpoint.
async function practiceServer(profile) {
  const token = randomBytes(32).toString('hex');
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '1',
      '-keyout',
      'key',
      '-out',
      'cert',
      '-subj',
      '/CN=localhost',
      '-addext',
      'subjectAltName=IP:127.0.0.1',
    ],
    { cwd: profile, stdio: 'ignore' },
  );
  const cert = await readFile(join(profile, 'cert'), 'utf8');
  const key = await readFile(join(profile, 'key'));
  const state = {
    requests: [],
    projects: [{ project: 'WE_KR', name: 'Practice report', description: 'Example report' }],
    saved: [
      {
        id: '60d49e17-8d85-49db-8534-99d7cbc68d76',
        name: 'Practice notes',
        version: 3,
        definitionHash: 'a'.repeat(64),
        conditions: 'Extract notes',
        inputs: [{ name: 'source.txt' }],
        outputs: ['notes.txt'],
      },
    ],
  };
  const server = createServer({ cert, key }, (req, res) => {
    const send = (json, code = 200) =>
      res.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(json));
    if (req.headers.authorization !== 'Bearer ' + token) return send({}, 401);
    if (req.method === 'GET') {
      if (req.url === '/health') return send({ status: 'ok', activeJob: null });
      if (req.url === '/capabilities')
        return send({
          uploadVersion: 2,
          inspectionReportVersion: 1,
          availableInputBytes: 1048576,
          chunkBytes: 1048576,
          savedWorkflowVersion: 1,
          workflowMetadataVersion: 1,
          workflowDeletionVersion: 1,
          inspectionWorkflows: state.projects,
        });
      if (req.url === '/workflows?view=desktop') return send(state.saved);
    }
    state.requests.push([req.method, req.url]);
    if (req.method !== 'DELETE') return send({}, 405);
    if (req.url === '/v1/inspections/WE_KR' && state.projects.length) state.projects = [];
    else if (
      req.url === '/v1/workflows/60d49e17-8d85-49db-8534-99d7cbc68d76?version=3' &&
      state.saved.length
    ) {
      if (state.requests.length === 1) return send({}, 409);
      state.saved = [];
    } else return send({}, 404);
    return send({ deleted: true });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    server,
    state,
    config: { endpoint: 'https://127.0.0.1:' + server.address().port, certificate: cert, token },
  };
}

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
