import { issueLocation } from './issueLocation';
import { comparison, evidence } from '../features/workflows/comparison';
import { z } from 'zod';
import { workflowDetails } from '../features/workflows/model';
import { validName } from '../features/workflows/visual/transferModel';
export const saveName = z.string().refine(validName);
export const filename = z
  .string()
  .regex(
    /^(?!(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])\.)[a-z0-9][a-z0-9_-]{0,63}\.(docx?|xlsx?|xlsm|pdf|txt|jpg|jpeg|png)$/i,
  );
const slot = z.object({ name: filename, original: z.string().max(255).optional() });
const bullets = z.array(z.string().trim().min(1).max(180)).min(1).max(6);
export const definition = z.object({
  inputs: z.array(slot).min(1).max(128),
  outputs: z.array(filename).min(1).max(64),
  comparison: comparison.optional(),
  ruleSummary: z.object({ inputs: bullets, business: bullets, outputs: bullets }).optional(),
  conditions: z.string().max(6000),
});
export const savedCard = definition.extend({
  id: z.uuid(),
  version: z.int().positive(),
  definitionHash: z.hash('sha256'),
  name: z.string().min(1).max(120),
  description: z.string().max(2000).optional(),
  icon: workflowDetails.shape.icon.optional(),
  iconColor: workflowDetails.shape.iconColor.optional(),
});
export type SavedCard = z.infer<typeof savedCard>;
export const review = z.object({
  reviewHash: z.hash('sha256'),
  pairs: z
    .array(evidence.extend({ output: filename, reference: filename }))
    .min(1)
    .max(64),
});
const guidanceText = z.string().max(500).trim().min(1);
export const visualQuestions = z
  .array(
    z.strictObject({
      issues: z.array(issueLocation.nullable().catch(null)).max(128).catch([]).exactOptional(),
      prompt: guidanceText,
      detail: guidanceText.exactOptional(),
      instructionIndex: z.int().min(0).max(199),
      options: z.array(z.string().max(120).trim().min(1)).max(4),
    }),
  )
  .min(1)
  .max(8);
export type VisualQuestion = z.infer<typeof visualQuestions>[number];
export type Execution = {
  id: string;
  summary: string;
  outputs: string[];
  question?: string;
  questions?: VisualQuestion[];
  candidate?: SavedCard;
  review?: z.infer<typeof review>;
};
const ids = z.array(z.uuid()).max(128);
export const message = z.strictObject({ text: z.string().trim().min(1).max(12000) });
export const publishForm = z.strictObject({
  name: z.string().trim().min(1).max(80),
  override: z.string().trim().max(1000),
});
export const details = workflowDetails
  .extend({ description: z.string().trim().min(1).max(2000) })
  .strict();
export const trialInputs = z.strictObject({
  files: ids.min(1),
  references: z.array(z.uuid().nullable()).min(1).max(64),
});
export const operation = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('account'),
    action: z.enum(['check', 'start', 'poll', 'cancel']),
    session: z.uuid(),
  }),
  z.strictObject({
    kind: z.literal('delete'),
    target: z.union([
      z.strictObject({ project: z.enum(['PIREKO', 'WE_KR']) }),
      z.strictObject({ id: z.uuid(), version: z.int().positive() }),
    ]),
  }),
  z.strictObject({ kind: z.literal('rollback'), id: z.uuid(), version: z.int().min(2) }),
  z.strictObject({
    kind: z.literal('suggest'),
    id: z.uuid(),
    definitionHash: z.hash('sha256'),
    choose: z.boolean(),
  }),
  z.strictObject({ kind: z.literal('pick'), multiple: z.boolean() }),
  z.strictObject({ kind: z.literal('visualPick') }),
  z.strictObject({ kind: z.literal('visualPreview'), id: z.uuid() }),
  z
    .strictObject({
      kind: z.literal('visualRun'),
      files: ids.min(1).refine((values) => new Set(values).size === values.length),
      message: message.shape.text.refine((text) => !text.includes('\0')),
      parent: z.uuid().optional(),
      questionId: z.uuid().optional(),
    })
    .refine((op) => !!op.parent === !!op.questionId),
  z.strictObject({ kind: z.literal('visualApprove'), id: z.uuid() }),
  z.strictObject({ kind: z.literal('visualDiscard'), files: ids }),
  z.strictObject({
    kind: z.literal('edit'),
    id: z.union([z.uuid(), z.enum(['PIREKO', 'WE_KR'])]),
    details,
  }),
  z.strictObject({
    kind: z.literal('execute'),
    id: z.uuid(),
    definitionHash: z.hash('sha256'),
    files: ids,
  }),
  z.strictObject({
    kind: z.literal('download'),
    from: z.int().min(0).max(63).optional(),
    names: z.array(saveName).min(1).max(64).optional(),
    id: z.uuid(),
    index: z.int().min(0).max(63).optional(),
    archive: z.boolean().optional(),
  }),
  z.strictObject({
    kind: z.literal('chat'),
    ...message.shape,
    files: ids,
    parent: z.uuid().optional(),
    originalInputs: z.literal(true).optional(),
    repair: z.uuid().optional(),
  }),
  z.strictObject({
    kind: z.literal('prepare'),
    id: z.uuid(),
    inputIndexes: z
      .array(z.int().min(0).max(127))
      .min(1)
      .max(128)
      .refine((a) => a.every((v, i) => !i || v > a[i - 1]!))
      .optional(),
  }),
  z.strictObject({
    kind: z.literal('trial'),
    id: z.uuid(),
    ...trialInputs.shape,
    comparison: comparison.optional(),
    additionalCases: z.array(trialInputs).min(1).max(9).optional(),
  }),
  z.strictObject({ kind: z.literal('publish'), id: z.uuid(), ...publishForm.shape }),
]);
export type Operation = z.infer<typeof operation>;
