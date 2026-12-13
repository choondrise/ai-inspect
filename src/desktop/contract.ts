import { operation, type SavedCard, type Execution } from './workflow';
import { z } from 'zod';
export const project = z.enum(['PIREKO', 'WE_KR']);
export type Project = z.infer<typeof project>;
export const role = z.enum(['workbook', 'previous']);
export type Role = z.infer<typeof role>;
export const runForm = z.strictObject({
  date: z.iso.date().refine((value) => !value.startsWith('0000')),
  workbook: z.uuid(),
  previous: z.uuid(),
});
export const card = z.strictObject({
  project,
  name: z.string().min(1).max(80),
  source: z.string().trim().min(1).max(80).optional(),
  version: z.string().trim().min(1).max(32).optional(),
  description: z.string().min(1).max(2000),
});
export type Card = z.infer<typeof card> &
  Partial<Pick<import('../features/workflows/model').WorkflowDetails, 'icon' | 'iconColor'>>;
export const commands = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('catalog') }),
  z.strictObject({ action: z.literal('workflow'), operation }),
  z.strictObject({ action: z.literal('configure') }),
  z.strictObject({ action: z.literal('file'), role }),
  z.strictObject({ action: z.literal('folder'), project, choose: z.boolean() }),
  z.strictObject({ action: z.literal('run'), project, ...runForm.shape }),
  z.strictObject({ action: z.literal('stop') }),
  z.strictObject({ action: z.literal('status') }),
  z.strictObject({ action: z.literal('save') }),
]);
export type Command = z.infer<typeof commands>;
export type FileChoice = { id: string; name: string; modified: number };
export type Selections = Partial<Record<Role, FileChoice>>;
export type Status = {
  stage: 'idle' | 'checking' | 'uploading' | 'running' | 'downloading' | 'stopping';
  percent?: number;
};
export type Reply = {
  error?: string;
  custom?: SavedCard[];
  authoring?: boolean;
  picked?: FileChoice[];
  execution?: Execution;
  notice?: string;
  catalog?: Card[];
  busy?: boolean;
  files?: Selections;
  folder?: string;
  folders?: Partial<Record<Project, string>>;
  status?: Status;
  output?: string;
  saved?: boolean;
};
export type Bridge = {
  [K in Command['action']]: (
    args: Omit<Extract<Command, { action: K }>, 'action'>,
  ) => Promise<Reply>;
};
declare global {
  interface Window {
    inspect: Bridge;
  }
}
