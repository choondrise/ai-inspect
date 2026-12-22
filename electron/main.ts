import { dialogText } from './dialogLanguage';
import { app, BrowserWindow, dialog, ipcMain, protocol, session, Menu } from 'electron';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { commands } from '../src/desktop/contract';
import { cleanAbandonedPreviews } from './visualCache';
import { Desktop } from './handlers';
import { placement, remember } from './settings';
const home = 'app://inspect/index.html';
const resources = new Map([
  ['index.html', 'text/html'],
  ['app.js', 'text/javascript'],
  ['app.css', 'text/css'],
]);
const policy =
  "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self' data:; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";
app.setName('AI Inspect');
if (app.isPackaged) {
  for (const flag of ['remote-debugging-port', 'remote-debugging-pipe', 'remote-debugging-address'])
    app.commandLine.removeSwitch(flag);
}
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true } },
]);
if (!app.requestSingleInstanceLock()) app.quit();
else
  void app
    .whenReady()
    .then(async () => {
      cleanAbandonedPreviews(app.getPath('userData'));
      Menu.setApplicationMenu(null);
      const ses = session.defaultSession;
      ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
      ses.setPermissionCheckHandler(() => false);
      ses.webRequest.onHeadersReceived((details, cb) =>
        cb({
          responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [policy] },
        }),
      );
      protocol.handle('app', async (request) => {
        const file = new URL(request.url).pathname.slice(1);
        const mime = resources.get(file);
        if (!mime || request.method !== 'GET' || request.url !== 'app://inspect/' + file)
          return new Response(null, { status: 404 });
        return new Response(new Uint8Array(await readFile(join(__dirname, file))), {
          headers: {
            'Content-Type': mime,
            'Content-Security-Policy': policy,
            'X-Content-Type-Options': 'nosniff',
          },
        });
      });
      const { maximized, ...bounds } = placement();
      const win = new BrowserWindow({
        ...bounds,
        show: false,
        minWidth: 720,
        minHeight: 500,
        icon: join(__dirname, 'icon.png'),
        webPreferences: {
          spellcheck: false,
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
          webSecurity: true,
          devTools: !app.isPackaged,
          preload: join(__dirname, 'preload.cjs'),
        },
      });
      const main = new Desktop(win);
      app.on('second-instance', () => {
        if (win.isMinimized()) win.restore();
        win.focus();
      });
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      win.webContents.on('will-navigate', (e) => e.preventDefault());
      win.webContents.on('will-attach-webview', (e) => e.preventDefault());
      ipcMain.handle('desktop:command', (event, ...args: unknown[]) => {
        const frame = event.senderFrame;
        if (
          event.sender !== win.webContents ||
          !frame ||
          frame !== win.webContents.mainFrame ||
          frame.url !== home ||
          args.length !== 1
        )
          throw new Error('Rejected request');
        const parsed = commands.safeParse(args[0]);
        if (!parsed.success) throw new Error('Invalid desktop request');
        return main.dispatch(parsed.data);
      });
      let closing = false;
      let finishClose = false;
      win.on('close', (event) => {
        if (closing && !finishClose) {
          event.preventDefault();
          return;
        }
        if (main.active && !finishClose) {
          const response = dialog.showMessageBoxSync(win, {
            type: 'warning',
            message: dialogText(win, 'An operation is in progress.'),
            detail: dialogText(
              win,
              'Closing will request cancellation. Processing may continue on the server.',
            ),
            buttons: [dialogText(win, 'Stay'), dialogText(win, 'Stop and close')],
            defaultId: 0,
            cancelId: 0,
          });
          if (response !== 1) {
            event.preventDefault();
            return;
          }
          event.preventDefault();
          closing = true;
          main.stop();
          const until = Date.now() + 5000;
          const timer = setInterval(() => {
            if (main.active && Date.now() < until) return;
            clearInterval(timer);
            finishClose = true;
            if (!win.isDestroyed()) win.close();
          }, 100);
          return;
        }
        remember(win);
      });
      await win.loadURL(home);
      if (maximized) win.maximize();
      win.show();
    })
    .catch(() => {
      console.error('Desktop startup failed.');
      app.exit(1);
    });
app.on('window-all-closed', () => app.quit());
