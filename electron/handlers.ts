import {
  destination,
  folderNames,
  inputPaths,
  validateFolders,
  withInputs,
  type FolderKey,
} from './folders';
import { dialogText, setDialogLanguage } from './dialogLanguage';
import { Workflows } from './workflows';
import { app, dialog, type BrowserWindow } from 'electron';
import { basename, dirname, extname, join } from 'node:path';
import { readFile, lstat } from 'node:fs/promises';
import { z } from 'zod';
import { Choices, extension, inspectFile } from './files';
import { Api, ConnectionProblem, OfflineProblem, Problem, credentials } from './network';
import { Reports } from './report';
import { LoginRequired } from './jobs';
import { readSettings, writeSettings, type Settings } from './settings';
import type { Command, Reply } from '../src/desktop/contract';

function networkError(error: unknown) {
  if (error instanceof OfflineProblem) return true;
  if (!(error instanceof Error && 'code' in error)) return false;
  const code = String(error.code);
  return (
    code.includes('CERT') ||
    code.includes('TLS') ||
    [
      'ECONNRESET',
      'ECONNREFUSED',
      'ENOTFOUND',
      'ETIMEDOUT',
      'EAI_AGAIN',
      'ENETUNREACH',
      'EHOSTUNREACH',
      'EPIPE',
    ].includes(code)
  );
}
function message(error: unknown) {
  if (error instanceof Problem) return error.message;
  if (error instanceof z.ZodError)
    return 'Invalid installation settings or incompatible server response.';
  const code = error instanceof Error && 'code' in error ? String(error.code) : '';
  if (code.includes('CERT') || code.includes('TLS'))
    return 'Server identity could not be verified. Check the installation settings.';
  return (
    new Map([
      ['ENOENT', 'File or folder unavailable. Choose it again.'],
      ['EEXIST', 'A file already exists there. Choose another filename.'],
      ['ENOSPC', 'Not enough space on this drive.'],
      ['EACCES', 'Access denied. Check file permissions.'],
      ['EPERM', 'Close the document or select another location.'],
      ['EBUSY', 'The file is in use. Close it and retry.'],
    ]).get(code) ?? 'Could not complete the request. Check the server connection and local files.'
  );
}
export class Desktop {
  private readonly choices = new Choices();
  private settings: Settings | undefined;
  private api: Api | undefined;
  private reports: Reports | undefined;
  private workflows: Workflows | undefined;
  private pending = false;
  private reportProject: string | undefined;
  private outputs = {
    start: (id?: string) =>
      destination(id ? this.settings?.outputFolders?.[id] : undefined, app.getPath('documents')),
    remember: async (id: string | undefined, path: string) => {
      if (!id || !this.settings || this.settings.outputFolders?.[id] === path) return true;
      const next = {
        ...this.settings,
        outputFolders: { ...this.settings.outputFolders, [id]: path },
      };
      try {
        await writeSettings(next);
        this.settings = next;
        return true;
      } catch {
        return false;
      }
    },
  };
  constructor(private readonly win: BrowserWindow) {}
  get active() {
    return this.reports !== undefined && this.reports.status.stage !== 'idle';
  }
  stop() {
    this.reports?.stop();
  }
  private connect(settings: Settings) {
    this.settings = settings;
    this.api = new Api(settings.connection);
    this.reports = new Reports(this.api);
    this.workflows = new Workflows(this.win, this.reports, this.outputs);
    this.reportProject = undefined;
    this.choices.clear();
  }
  async dispatch(cmd: Command): Promise<Reply> {
    if (cmd.action === 'language') {
      setDialogLanguage(this.win, cmd.locale);
      return {};
    }
    if (cmd.action === 'status') {
      const current = this.reports?.status ?? { stage: 'idle' };
      const trialCase = this.reports?.trialCase;
      return { status: trialCase ? { ...current, trialCase } : current };
    }
    if (cmd.action === 'stop') {
      this.stop();
      return {};
    }
    if (this.pending) return { error: 'Another operation is in progress.' };
    this.pending = true;
    if (this.reports) this.reports.failedCase = undefined;
    try {
      return await this.handle(cmd);
    } catch (error) {
      if (cmd.action === 'folder') {
        if (cmd.slot === undefined) this.choices.clear();
        return { error: message(error), files: {}, folderSlot: cmd.slot };
      }
      if (error instanceof LoginRequired) return { error: error.message, account: error.account };
      const issue = error instanceof ConnectionProblem ? error : undefined;
      if (
        cmd.action === 'catalog' ||
        cmd.action === 'configure' ||
        issue ||
        ((cmd.action === 'workflow' || cmd.action === 'run') && networkError(error))
      ) {
        const endpoint =
          cmd.action !== 'configure' ? this.settings?.connection.endpoint : undefined;
        return {
          error: message(error),
          connection: issue?.connection ?? 'offline',
          ...(issue?.revision && { revision: issue.revision }),
          ...(endpoint && { endpoint }),
        };
      }
      return {
        error: message(error),
        ...(this.reports?.failedCase !== undefined && { failedCase: this.reports.failedCase }),
      };
    } finally {
      this.pending = false;
    }
  }
  private async suggest(key: FolderKey, choose: boolean, slot?: number): Promise<Reply> {
    const settings = this.settings!;
    const custom = 'id' in key;
    const id = custom ? key.id : key.project;
    const slots = custom
      ? await this.workflows!.inputSlots(key.id, key.definitionHash)
      : [{ name: 'book.xlsx' }, { name: 'template.docx' }];
    const prior = inputPaths(settings, key, slots.length);
    const paths = [...prior];
    const types = slots.map(({ name }) => extname(name).toLowerCase());
    const all = slot === undefined;
    const shared = new Set(types).size === types.length;
    if (choose || (!paths.some(Boolean) && shared)) {
      const selected = (
        await dialog.showOpenDialog(this.win, {
          title: dialogText(this.win, 'Choose folder'),
          properties: ['openDirectory'],
          defaultPath: paths[slot ?? 0] || app.getPath('documents'),
        })
      ).filePaths[0];
      if (!selected) return {};
      if (all) paths.fill(selected);
      else paths[slot] = selected;
    }
    validateFolders(paths, types, slot);
    if (all && paths.some((path) => !path))
      throw new Problem('Choose a folder for each input first.');
    const reply: Reply = { folders: { [id]: folderNames(paths) }, folderSlot: slot };
    if (custom) {
      const picked = [];
      if (all && new Set(paths).size === 1)
        picked.push(...(await this.workflows!.suggest(paths[0]!, slots)));
      else
        for (const [i, input] of slots.entries()) {
          if (all || i === slot)
            picked.push(...(await this.workflows!.suggest(paths[i]!, [input])));
        }
      reply.picked = picked;
    } else {
      if (all && paths[0] === paths[1]) reply.files = await this.choices.latest(paths[0]!);
      else {
        reply.files = {};
        for (const [i, role] of (['workbook', 'previous'] as const).entries()) {
          if (all || i === slot)
            Object.assign(reply.files, await this.choices.latest(paths[i]!, role));
        }
      }
    }
    const next = withInputs(settings, key, paths);
    if (paths.some((path, i) => path !== prior[i])) {
      await writeSettings(next);
      this.settings = next;
    }
    return reply;
  }
  private async handle(cmd: Command): Promise<Reply> {
    if (cmd.action === 'configure') {
      const path = (
        await dialog.showOpenDialog(this.win, {
          title: dialogText(this.win, 'Choose trusted installation settings'),
          properties: ['openFile'],
          filters: [{ name: dialogText(this.win, 'AI Inspect connection'), extensions: ['json'] }],
        })
      ).filePaths[0];
      if (!path) return {};
      const stat = await lstat(path);
      if (!stat.isFile() || stat.size > 32768) throw new Problem('Invalid installation file.');
      const connection = credentials.parse(JSON.parse(await readFile(path, 'utf8')));
      const response = await new Api(connection).catalog();
      const settings = { connection, folders: {} };
      await writeSettings(settings);
      this.connect(settings);
      return response;
    }
    if (!this.settings) {
      const saved = await readSettings();
      if (saved) this.connect(saved);
    }
    if (!this.api || !this.reports || !this.settings)
      return {
        connection: 'unconfigured',
        error: 'Select the installation file provided by your administrator.',
      };
    switch (cmd.action) {
      case 'workflow': {
        const op = cmd.operation;
        if (op.kind === 'edit' && (op.id === 'PIREKO' || op.id === 'WE_KR')) {
          const next = {
            ...this.settings,
            display: { ...this.settings.display, [op.id]: op.details },
          };
          await writeSettings(next);
          this.settings = next;
          return { notice: 'Changes saved on this device.' };
        }
        if (op.kind !== 'suggest') return this.workflows!.handle(op);
        return this.suggest(op, op.choose, op.slot);
      }
      case 'catalog': {
        const response = await this.api.catalog();
        const folders: NonNullable<Reply['folders']> = {};
        for (const { project } of response.catalog)
          folders[project] = folderNames(inputPaths(this.settings, { project }, 2));
        for (const card of response.custom)
          folders[card.id] = folderNames(inputPaths(this.settings, card, card.inputs.length));
        return {
          ...response,
          folders,
          catalog: response.catalog.map((card) => ({
            ...card,
            ...this.settings?.display?.[card.project],
          })),
        };
      }
      case 'file': {
        const name = dialogText(
          this.win,
          cmd.role === 'workbook' ? 'Excel workbook' : 'Word template',
        );
        const path = (
          await dialog.showOpenDialog(this.win, {
            title: name,
            properties: ['openFile'],
            filters: [{ name, extensions: [extension[cmd.role].slice(1)] }],
          })
        ).filePaths[0];
        return path ? { files: this.choices.set(await inspectFile(path, cmd.role)) } : {};
      }
      case 'folder':
        return this.suggest(cmd, cmd.choose, cmd.slot);
      case 'run': {
        const { project, date } = cmd;
        const output = await this.reports.run(project, date, [
          this.choices.get('workbook', cmd.workbook),
          this.choices.get('previous', cmd.previous),
        ]);
        this.reportProject = project;
        return { output };
      }
      case 'save': {
        if (!this.reports.filename) throw new Problem('No result ready.');
        const chosen = await dialog.showSaveDialog(this.win, {
          title: dialogText(this.win, 'Save report as a new document'),
          defaultPath: join(
            await this.outputs.start(this.reportProject),
            basename(this.reports.filename),
          ),
          filters: [{ name: dialogText(this.win, 'Word document'), extensions: ['docx'] }],
        });
        if (!chosen.filePath) return {};
        await this.reports.save(chosen.filePath);
        if (!(await this.outputs.remember(this.reportProject, dirname(chosen.filePath))))
          return { notice: 'Saved, but the folder could not be remembered.' };
        return { saved: true };
      }
      default:
        return {};
    }
  }
}
