import { z } from 'zod';

const rule = z.enum(['word-body', 'word-tables', 'word-headers', 'excel-cells', 'images']);
export type Rule = z.infer<typeof rule>;
export const comparison = z
  .array(rule)
  .max(rule.options.length)
  .refine((ids) => new Set(ids).size === ids.length);

export function availableRules(outputs: readonly string[]) {
  const word = outputs.some((name) => /\.docx$/i.test(name));
  const excel = outputs.some((name) => /\.xlsx$/i.test(name));
  return rule.options.filter((id) =>
    id === 'images' ? word || excel : id === 'excel-cells' ? excel : word,
  );
}

// Embedded media alone never replaces checking the contents of a document.
export function selectedRules(outputs: readonly string[], requested: Rule[] = []) {
  const rules = availableRules(outputs).filter((id) => requested.includes(id));
  return rules.some((id) => id !== 'images') ? rules : [];
}

export function sameRules(a: Rule[], b: Rule[]) {
  return a.length === b.length && a.every((id) => b.includes(id));
}

const excerpt = z
  .string()
  .max(120)
  .regex(/^[^\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]*$/u)
  .nullable();

export const evidence = z.object({
  comparison: comparison.optional(),
  match: z.boolean(),
  exact: z.boolean().optional(),
  details: z
    .array(
      z
        .strictObject({
          location: z
            .string()
            .min(1)
            .max(120)
            .regex(/^[^\p{Cc}\p{Cf}\p{Cs}]*$/u),
          expected: excerpt,
          generated: excerpt,
        })
        .refine((value) => value.expected !== null || value.generated !== null),
    )
    .max(10)
    .optional(),
  differences: z
    .array(
      z
        .string()
        .min(1)
        .max(120)
        .regex(/^[^\p{Cc}\p{Cf}\p{Cs}]*$/u),
    )
    .max(10)
    .optional(),
});

export type Evidence = z.infer<typeof evidence>;

export function confirmsRules(pair: Evidence & { output: string }, requested: Rule[] = []) {
  const rules = selectedRules([pair.output], requested);
  if (
    pair.details?.length &&
    (!rules.length ||
      pair.match ||
      new Set(pair.details.map((item) => item.location)).size !== pair.details.length ||
      pair.details.some((item) => !pair.differences?.includes(item.location)))
  )
    return false;
  if (!sameRules(pair.comparison ?? [], rules)) return false;
  if (!rules.length) return pair.exact === undefined || pair.exact === pair.match;
  return (
    pair.exact !== undefined &&
    (!pair.exact || pair.match) &&
    pair.differences !== undefined &&
    pair.match === (pair.differences.length === 0)
  );
}
