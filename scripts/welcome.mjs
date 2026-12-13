import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

// Only the directory made here is disposable. Never accept a profile path from the caller.
export async function withWelcomeProfile(run) {
  const profile = await mkdtemp(resolve(tmpdir(), 'ai-inspect-welcome-'));
  try {
    await run(['--user-data-dir=' + profile, '.'], profile);
  } finally {
    await rm(profile, { recursive: true, force: true, maxRetries: 5 });
  }
  return profile;
}

if (import.meta.main) {
  const { default: electron } = await import('electron');
  console.log('Welcome session. Closing the window discards this temporary profile.');
  await withWelcomeProfile(async (args) => {
    const child = spawn(electron, args, { stdio: 'inherit' });
    const [code] = await once(child, 'close');
    process.exitCode = code ?? 1;
  });
}
