import { useState } from 'react';
import { Transfer } from '../features/workflows/visual/Transfer';
import type { TransferState } from '../features/workflows/visual/transferModel';
import type { Reply } from './contract';
import type { Task } from './useOperation';
import type { Doc } from './visualPlan';
export function useVisualTransfers(
  task: Task,
  pick: () => void,
  id: string | undefined,
  docs: Doc[],
) {
  const [aliases, set] = useState<Record<string, string>>({});
  const [finished, finish] = useState<TransferState>();
  const [offset, resume] = useState(0);
  const [single, select] = useState<number>();
  const names = docs.map((d) => aliases[d.name] ?? d.name);
  function clear() {
    finish(undefined);
    set({});
  }
  function rename(index: number, name: string) {
    if (
      names.some(
        (n, i) => i !== index && n.normalize().toLowerCase() === name.normalize().toLowerCase(),
      )
    )
      return false;
    set({ ...aliases, [docs[index]!.name]: name });
    finish(undefined);
    task.reset();
    return true;
  }
  function download(index?: number, from = 0) {
    if (!id || task.pending) return;
    finish(undefined);
    select(index);
    resume(from);
    task.run(
      {
        kind: 'download',
        id,
        names,
        ...(from ? { from } : {}),
        ...(index === undefined ? {} : { index }),
      },
      (reply) => {
        if (reply.resumeAt !== undefined) resume(reply.resumeAt);
        finish(reply.transfer);
      },
    );
  }
  function uploaded(reply: Reply) {
    if (!reply.visualFiles?.length || reply.visualFailures?.length) return;
    finish({
      down: false,
      state: 'done',
      files: reply.visualFiles.map((f) => ({ name: f.name, size: 0, bytes: 0, phase: 'done' })),
    });
  }
  const live = task.kind === 'visualPick' || task.kind === 'download';
  const interrupted =
    task.error && task.lastTransfer
      ? {
          ...task.lastTransfer,
          state: task.error.toLowerCase().includes('stop')
            ? ('stopped' as const)
            : ('error' as const),
        }
      : undefined;
  const state = live ? task.status?.transfer : task.pending ? undefined : (finished ?? interrupted);
  function stop() {
    void window.inspect.stop({});
  }
  const card = state ? (
    <Transfer
      value={state}
      stop={stop}
      dismiss={() => {
        finish(undefined);
        task.reset();
      }}
      retry={() => {
        if (state.down) download(single, offset);
        else pick();
      }}
    />
  ) : null;
  return { aliases, rename, download, stop, card, clear, uploaded, reset: () => finish(undefined) };
}
