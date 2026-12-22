import type { Doc } from './visualPlan';

// Bound simultaneous EJ2 models separately from the entire session's preview budget.
const residentBytes = 24 * 1024 * 1024;
export function recentViewers<T extends Doc>(current: T, previous: T[], pressure: boolean) {
  const next = [current];
  let total = current.bytes;
  if (!pressure)
    for (const doc of previous) {
      if (doc.id === current.id || total + doc.bytes > residentBytes) continue;
      next.push(doc);
      total += doc.bytes;
      if (next.length === 3) break;
    }
  return next;
}

export function idleCandidate(docs: Doc[], current: Doc, mounted: Doc[]) {
  if (mounted.length >= 3 || !mounted.some((d) => d.id === current.id)) return;
  const next = docs[docs.indexOf(current) + 1];
  if (!next || next.bytes > 1024 * 1024 || mounted.some((d) => d.id === next.id)) return;
  if (recentViewers(next, mounted, false).length === mounted.length + 1) return next;
  return undefined;
}
