import { basename } from 'node:path';
import { stat } from 'node:fs/promises';
import type { Settings } from './settings';
import type { Project } from '../src/desktop/contract';
import { Problem } from './network';

export type FolderKey = { project: Project } | { id: string; definitionHash: string };
export function inputPaths(settings: Settings, key: FolderKey, count: number) {
  const builtIn = 'project' in key;
  const saved = settings.inputFolders?.[builtIn ? key.project : key.id];
  const shared = builtIn ? settings.folders[key.project] : settings.customFolders?.[key.id];
  const hash = builtIn ? undefined : key.definitionHash;
  if (saved && saved.hash !== hash) return Array<string>(count).fill('');
  return Array.from({ length: count }, (_, i) => saved?.paths[i] ?? shared ?? '');
}

export function folderNames(paths: string[]) {
  return paths.map((path) => (path ? basename(path) || 'Selected folder' : ''));
}

export function withInputs(settings: Settings, key: FolderKey, paths: string[]): Settings {
  const id = 'project' in key ? key.project : key.id;
  const hash = 'project' in key ? {} : { hash: key.definitionHash };
  return { ...settings, inputFolders: { ...settings.inputFolders, [id]: { ...hash, paths } } };
}

export function validateFolders(paths: string[], types: string[], slot?: number) {
  if (slot !== undefined && !types[slot]) throw new Problem('Choose a file for each role.');
  const used = new Set<string>();
  for (const [i, path] of paths.entries()) {
    if (!path) continue;
    const key = JSON.stringify([
      process.platform === 'win32' ? path.toLowerCase() : path,
      types[i],
    ]);
    if (used.has(key))
      throw new Problem(
        'Use different folders for inputs of the same type, or choose files manually.',
      );
    used.add(key);
  }
}

export async function destination(path: string | undefined, fallback: string) {
  if (path && (await stat(path).catch(() => undefined))?.isDirectory()) return path;
  return fallback;
}

export type OutputFolders = {
  start: (id?: string) => Promise<string>;
  remember: (id: string | undefined, path: string) => Promise<boolean>;
};
