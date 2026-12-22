import { dialogText, setDialogLanguage } from './dialogLanguage';
import { Workflows } from './workflows';
import { app, dialog, type BrowserWindow } from 'electron';
import { basename, join } from 'node:path';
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
  constructor(private readonly win: BrowserWindow) {
    const clear = () => this.workflows?.clearVisual();
    win.once('closed', clear);
    win.webContents.on('render-process-gone', clear);
    // Word creates child frames. Only a main-frame navigation ends the session.
    win.webContents.on('did-navigate', clear);
  }
  get active() {
    return this.reports !== undefined && this.reports.status.stage !== 'idle';
  }
  stop() {
    this.reports?.stop();
  }
  private connect(settings: Settings) {
    this.workflows?.clearVisual();
    this.settings = settings;
    this.api = new Api(settings.connection);
    this.reports = new Reports(this.api);
    this.workflows = new Workflows(this.win, this.reports);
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
    // Session teardown must also invalidate previews whose IPC request is still in flight.
    if (cmd.action === 'workflow' && cmd.operation.kind === 'visualDiscard') {
      this.workflows?.discardVisual(cmd.operation.files);
      return {};
    }
    // Local preview reads do not occupy, cancel, or change the current server operation.
    if (cmd.action === 'workflow' && cmd.operation.kind === 'visualPreview') {
      if (!this.workflows) return { error: 'Preview no longer available.' };
      try {
        return await this.workflows.handle(cmd.operation);
      } catch (error) {
        return { error: message(error) };
      }
    }
    if (this.pending) return { error: 'Another operation is in progress.' };
    this.pending = true;
    if (this.reports) this.reports.failedCase = undefined;
    try {
      return await this.handle(cmd);
    } catch (error) {
      if (cmd.action === 'folder') {
        this.choices.clear();
        return { error: message(error), files: {} };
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
        const stored = this.settings.customFolders?.[op.id];
        const path =
          op.choose || !stored
            ? (
                await dialog.showOpenDialog(this.win, {
                  title: dialogText(this.win, 'Choose folder'),
                  properties: ['openDirectory'],
                })
              ).filePaths[0]
            : stored;
        if (!path) return {};
        const picked = await this.workflows!.suggest(op.id, op.definitionHash, path);
        if (path !== stored) {
          const next = {
            ...this.settings,
            customFolders: { ...this.settings.customFolders, [op.id]: path },
          };
          await writeSettings(next);
          this.settings = next;
        }
        return { picked, folder: basename(path) || 'Selected folder' };
      }
      case 'catalog': {
        const response = await this.api.catalog();
        const folders: NonNullable<Reply['folders']> = {};
        for (const { project } of response.catalog) {
          const path = this.settings.folders[project];
          if (path) folders[project] = basename(path) || 'Selected folder';
        }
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
      case 'folder': {
        const settings = this.settings;
        const path = cmd.choose
          ? (
              await dialog.showOpenDialog(this.win, {
                title: dialogText(this.win, 'Choose folder'),
                properties: ['openDirectory'],
              })
            ).filePaths[0]
          : settings.folders[cmd.project];
        if (!path) return {};
        const files = await this.choices.latest(path);
        if (cmd.choose) {
          const next = { ...settings, folders: { ...settings.folders, [cmd.project]: path } };
          await writeSettings(next);
          this.settings = next;
        }
        return {
          folder: basename(path) || 'Selected folder',
          files,
        };
      }
      case 'run': {
        const { project, date } = cmd;
        const output = await this.reports.run(project, date, [
          this.choices.get('workbook', cmd.workbook),
          this.choices.get('previous', cmd.previous),
        ]);
        return { output };
      }
      case 'save': {
        if (!this.reports.filename) throw new Problem('No result ready.');
        const chosen = await dialog.showSaveDialog(this.win, {
          title: dialogText(this.win, 'Save report as a new document'),
          defaultPath: join(app.getPath('documents'), basename(this.reports.filename)),
          filters: [{ name: dialogText(this.win, 'Word document'), extensions: ['docx'] }],
        });
        if (!chosen.filePath) return {};
        await this.reports.save(chosen.filePath);
        return { saved: true };
      }
      default:
        return {};
    }
  }
}
