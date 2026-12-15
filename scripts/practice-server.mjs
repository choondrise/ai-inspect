import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:https';
import { join } from 'node:path';

// This journey never accepts an external installation file or endpoint.
export async function practiceServer(profile) {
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
          aiWorkflowVersion: 1,
          trialVersion: 1,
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
