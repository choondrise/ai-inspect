import { contextBridge, ipcRenderer } from 'electron';
import type { Bridge, Command, Reply } from '../src/desktop/contract';
function send(command: Command): Promise<Reply> {
  return ipcRenderer.invoke('desktop:command', command) as Promise<Reply>;
}
const bridge: Bridge = {
  language: ({ locale }) => send({ action: 'language', locale }),
  workflow: ({ operation }) => send({ action: 'workflow', operation }),
  catalog: () => send({ action: 'catalog' }),
  configure: () => send({ action: 'configure' }),
  file: ({ role }) => send({ action: 'file', role }),
  folder: ({ project, choose }) => send({ action: 'folder', project, choose }),
  run: ({ date, project, workbook, previous }) =>
    send({ action: 'run', date, project, workbook, previous }),
  save: () => send({ action: 'save' }),
  status: () => send({ action: 'status' }),
  stop: () => send({ action: 'stop' }),
};
contextBridge.exposeInMainWorld('inspect', bridge);
