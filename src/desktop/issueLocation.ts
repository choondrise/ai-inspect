import { z } from 'zod';
import { field, range, type Picked } from '../features/workflows/visual/selection';
const file = z.string().regex(/^input_\d{2,3}\.(?:xls[xm]?|docx)$/);
const text = z
  .string()
  .min(1)
  .regex(/^[^\p{Cc}\p{Cf}\p{Cs}]+$/u);
export const issueLocation = z.union([
  z.strictObject({ file, sheet: text.max(31), cell: z.string().regex(/^[A-Z]{1,3}[1-9]\d{0,6}$/) }),
  z.strictObject({
    file,
    quote: text.max(160).refine((s) => !!s.trim()),
    occurrence: z.int().min(1).max(10000).optional(),
  }),
]);
export function issuePick(
  issue: z.infer<typeof issueLocation>,
  doc: { name: string; format: string },
): Picked | undefined {
  if ('quote' in issue) {
    if (doc.format !== 'sfdt') return;
    return { ...field(doc.name, issue.quote, 0), occurrence: issue.occurrence ?? 1 };
  }
  if (doc.format !== 'spreadsheet') return;
  const letters = issue.cell.replace(/\d+$/, '');
  const x = [...letters].reduce((n, c) => 26 * n + c.charCodeAt(0) - 64, 0) - 1;
  const y = Number(issue.cell.slice(letters.length)) - 1;
  if (x < 0 || y < 0 || x >= 16384 || y >= 1048576) return;
  return range(issue.sheet, x, y, x, y, doc.name);
}
