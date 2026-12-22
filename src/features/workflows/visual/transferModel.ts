export type TransferItem = {
  name: string;
  size: number;
  bytes: number;
  phase: 'waiting' | 'reading' | 'sending' | 'preparing' | 'verifying' | 'done' | 'failed';
};
export type TransferState = {
  down: boolean;
  files: TransferItem[];
  remaining?: number;
  state: 'running' | 'done' | 'stopped' | 'error';
};
export function totals(files: TransferItem[]) {
  const total = files.reduce((n, f) => n + f.size, 0);
  const bytes = files.reduce((n, f) => n + f.bytes, 0);
  return { total, bytes, percent: total ? Math.floor((100 * bytes) / total) : 0 };
}
export function validName(name: string) {
  return (
    name.length <= 124 &&
    !/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(name) &&
    /^[\p{L}\p{N}_-][\p{L}\p{M}\p{N}_. ()-]*\.(?:docx|xls[xm]?)$/iu.test(name) &&
    !/[ .]\./.test(name) &&
    new TextEncoder().encode(name).length <= 240
  );
}
