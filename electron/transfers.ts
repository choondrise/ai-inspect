import { join, extname } from 'node:path';
import { saveVerified } from './files';
import type { Reports } from './report';
import type { Result } from './jobs';
import type { Reply, Status } from '../src/desktop/contract';

import { Problem } from './network';

import {
  totals,
  type TransferItem,
  type TransferState,
} from '../src/features/workflows/visual/transferModel';
import { saveName } from '../src/desktop/workflow';
export function outputNames(outputs: { name: string }[], names: string[]) {
  if (
    names.length !== outputs.length ||
    new Set(names.map((n) => n.normalize().toLowerCase())).size !== names.length ||
    outputs.some(
      (o, i) => !saveName.safeParse(names[i]).success || extname(o.name) !== extname(names[i]!),
    )
  )
    throw new Problem('Invalid output file names.');
  return names;
}
export class Transfers {
  private started = performance.now();
  readonly files: TransferItem[];
  constructor(
    private jobs: { status: Status },
    private down: boolean,
    items: { name: string; size: number }[],
  ) {
    this.files = items.map(({ name, size }) => ({ name, size, phase: 'waiting', bytes: 0 }));
  }
  update(index: number, phase: TransferItem['phase'], bytes = 0) {
    if (this.jobs.status.stage === 'stopping') return;
    const item = this.files[index]!;
    item.phase = phase;
    item.bytes =
      phase === 'done' || phase === 'verifying' || phase === 'preparing'
        ? item.size
        : Math.min(item.size, bytes);
    const { total, bytes: sent, percent } = totals(this.files);
    const elapsed = (performance.now() - this.started) / 1000;
    const transfer: TransferState = { down: this.down, files: this.files, state: 'running' };
    if (sent > 0 && sent < total && elapsed >= 1 && phase === 'sending')
      transfer.remaining = Math.ceil((elapsed * (total - sent)) / sent);
    this.jobs.status = { stage: this.down ? 'downloading' : 'uploading', percent, transfer };
  }
}

export function saveVisualFiles(
  jobs: Reports,
  job: Result,
  selected: { i: number; name: string; size: number }[],
  path: string,
): Promise<Reply> {
  const single = selected.length === 1;
  return jobs.operation('downloading', async (signal) => {
    const transfers = new Transfers(jobs, true, selected);
    const saved: string[] = [];
    try {
      for (const [k, item] of selected.entries()) {
        signal.throwIfAborted();
        transfers.update(k, 'sending');
        await saveVerified(
          single ? path : join(path, item.name),
          job.outputs[item.i]!,
          (write) =>
            jobs.receive(job, item.i, signal, write, (n) =>
              transfers.update(k, n === item.size ? 'verifying' : 'sending', n),
            ),
          extname(item.name).toLowerCase(),
        );
        saved.push(item.name);
        transfers.update(k, 'done');
      }
      return { saved: true, transfer: { down: true, state: 'done', files: transfers.files } };
    } catch (error) {
      if (!saved.length) {
        if (signal.aborted) throw new Problem('Download stopped.');
        throw error;
      }
      return {
        saved: false,
        transfer: {
          down: true,
          state: signal.aborted ? 'stopped' : 'error',
          files: transfers.files,
        },
        resumeAt: selected[saved.length]!.i,
        notice:
          'Saved ' +
          saved.length +
          ' of ' +
          selected.length +
          '. Not saved: ' +
          selected
            .slice(saved.length)
            .map((x) => x.name)
            .join(', '),
      };
    }
  });
}
