import { z } from 'zod';

const missingReferences =
  'Match every output to an uploaded reference or an approved assistant example.';
const trialFile = z.object({ id: z.union([z.number(), z.uuid()]), name: z.string() });
const trialReference = z.object({
  output: z.string(),
  name: z.string(),
  fileId: z.union([z.number(), z.uuid()]).optional(),
});
const trialSchema = z.object({
  testFiles: z.array(trialFile).min(1, 'Choose at least one test file.'),
  referenceFiles: z.array(trialFile),
  references: z.array(trialReference).min(1, missingReferences),
});

export type TrialCase = z.infer<typeof trialSchema>;
export type TrialConfiguration = TrialCase & { additionalCases?: TrialCase[] };
export type TrialFile = z.infer<typeof trialFile>;
export const blankCase = (): TrialCase => ({ testFiles: [], referenceFiles: [], references: [] });
export function trialCases({ additionalCases = [], ...first }: TrialConfiguration) {
  return [first, ...additionalCases];
}
export function joinCases(cases: TrialCase[]): TrialConfiguration {
  if (!cases.length || cases.length > 10) throw new RangeError('Invalid number of trial cases');
  return cases.length === 1 ? cases[0]! : { ...cases[0]!, additionalCases: cases.slice(1) };
}
export type Roles = readonly { name: string; original?: string | undefined }[];
const extension = (name: string) => name.split('.').at(-1)?.toLowerCase();
export function compatible(roles: Roles | undefined, name: string, output: string) {
  return !roles || extension(name) === extension(output);
}
export function caseSchema(outputNames: readonly string[], roles?: Roles) {
  return trialSchema.extend({
    testFiles: trialSchema.shape.testFiles.refine(
      (files) =>
        !roles ||
        (files.length === roles.length &&
          roles.every((role, i) => compatible(roles, files[i]!.name, role.name))),
      'Choose one file per input in the listed order and format.',
    ),
    references: trialSchema.shape.references.refine(
      (matches) => outputNames.every((output) => matches.some((match) => match.output === output)),
      missingReferences,
    ),
  });
}
