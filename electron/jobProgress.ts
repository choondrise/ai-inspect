import { z } from 'zod';
import { progressStage, type Status } from '../src/desktop/contract';

const entry = z.strictObject({
  seq: z.int().positive(),
  stage: progressStage,
  at: z.int().nonnegative().max(86400),
});
const history = z.array(entry).refine((items) =>
  items.every((item, i) => {
    const prior = items[i - 1];
    return !prior || (item.seq > prior.seq && item.at >= prior.at);
  }),
);

// Progress is optional. Reject malformed or stale snapshots without invalidating
// the independent job result or exposing a broker message to the renderer.
export function updateProgress(status: Status, data: unknown): Status {
  if (status.stage !== 'running' || !Array.isArray(data) || !data.length || data.length > 128)
    return status;
  const parsed = history.safeParse(data);
  if (!parsed.success) return status;
  const last = status.progress?.at(-1);
  const next = parsed.data.at(-1)!;
  if (last && (next.seq <= last.seq || next.at < last.at)) return status;
  return { ...status, progress: parsed.data };
}
