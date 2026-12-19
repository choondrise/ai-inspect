import { app, safeStorage, screen, type BrowserWindow } from 'electron';
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { Problem, credentials } from './network';
import { details } from '../src/desktop/workflow';
const privateSettings = z.strictObject({
  connection: credentials,
  display: z.strictObject({ PIREKO: details.optional(), WE_KR: details.optional() }).optional(),
  inputFolders: z
    .record(
      z.union([z.uuid(), z.enum(['PIREKO', 'WE_KR'])]),
      z.strictObject({
        hash: z.hash('sha256').optional(),
        paths: z.array(z.string()).max(128),
      }),
    )
    .optional(),
  outputFolders: z.record(z.union([z.uuid(), z.enum(['PIREKO', 'WE_KR'])]), z.string()).optional(),
  customFolders: z.record(z.uuid(), z.string()).optional(),
  folders: z.strictObject({ PIREKO: z.string().optional(), WE_KR: z.string().optional() }),
});
export type Settings = z.infer<typeof privateSettings>;
const bounds = z.object({
  x: z.int(),
  y: z.int(),
  width: z.int().positive(),
  height: z.int().positive(),
  maximized: z.boolean(),
});
const path = (file: string) => join(app.getPath('userData'), file);
async function protectedStore() {
  if (
    !(await safeStorage.isAsyncEncryptionAvailable()) ||
    (process.platform === 'linux' &&
      ['basic_text', 'unknown'].includes(safeStorage.getSelectedStorageBackend()))
  )
    throw new Problem('Unlock the operating system keychain to use this installation.');
}
export async function readSettings() {
  if (!existsSync(path('installation.bin'))) return;
  await protectedStore();
  return privateSettings.parse(
    JSON.parse(
      (await safeStorage.decryptStringAsync(readFileSync(path('installation.bin')))).result,
    ),
  );
}
export async function writeSettings(settings: Settings) {
  await protectedStore();
  const encrypted = await safeStorage.encryptStringAsync(
    JSON.stringify(privateSettings.parse(settings)),
  );
  writeFileSync(path('installation.tmp'), encrypted, { mode: 0o600 });
  renameSync(path('installation.tmp'), path('installation.bin'));
}
export function placement() {
  try {
    const saved = bounds.parse(JSON.parse(readFileSync(path('window.json'), 'utf8')));
    const area = screen.getDisplayMatching(saved).workArea;
    const width = Math.min(saved.width, area.width),
      height = Math.min(saved.height, area.height);
    return {
      width,
      height,
      x: Math.max(area.x, Math.min(saved.x, area.x + area.width - width)),
      y: Math.max(area.y, Math.min(saved.y, area.y + area.height - height)),
      maximized: saved.maximized,
    };
  } catch {
    const area = screen.getPrimaryDisplay().workArea;
    return {
      width: Math.min(area.width, 1200),
      height: Math.min(area.height, 800),
      maximized: false,
    };
  }
}
export function remember(window: BrowserWindow) {
  try {
    writeFileSync(
      path('window.json'),
      JSON.stringify({ ...window.getNormalBounds(), maximized: window.isMaximized() }),
      { mode: 0o600 },
    );
  } catch {
    console.warn('Could not save window placement');
  }
}
