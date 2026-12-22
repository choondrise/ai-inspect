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
  z.strictObject({ action: z.literal('language'), locale: z.enum(['en', 'hr']) }),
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
export const progressStage = z.enum([
  'initializing',
  'reading-documents',
  'planning',
  'processing-documents',
  'repairing',
  'checking-result',
  'comparing',
  'summarizing',
  'reading-images',
  'trial',
  'responding',
]);
export type ProgressStage = z.infer<typeof progressStage>;
export type ProgressEvent = { seq: number; stage: ProgressStage; at: number };
export type Status = {
  stage: 'idle' | 'checking' | 'uploading' | 'running' | 'downloading' | 'stopping';
  percent?: number;
  transfer?: import('../features/workflows/visual/transferModel').TransferState;
  trialCase?: { index: number; count: number };
  progress?: ProgressEvent[];
  runStartedAt?: number;
};
export const accountState = z.strictObject({
  state: z.enum(['ready', 'failed', 'expired', 'cancelled', 'unavailable', 'signedOut', 'waiting']),
  url: z
    .string()
    .regex(/^https:\/\/(?:auth\.openai\.com|chatgpt\.com)\/[a-zA-Z0-9_/-]{1,120}$/)
    .optional(),
  code: z
    .string()
    .regex(/^[A-Za-z0-9-]{4,32}$/)
    .optional(),
});
export const visualPreview = z.strictObject({
  format: z.enum(['sfdt', 'spreadsheet']),
  data: z
    .string()
    .min(1)
    .max(32 * 1024 * 1024),
});
export type VisualFile = {
  id: string;
  name: string;
  format: z.infer<typeof visualPreview>['format'];
  bytes: number;
};
export type VisualFailure = {
  name: string;
  reason: 'size' | 'previewLimit' | 'invalid' | 'busy' | 'unavailable' | 'limit' | 'read';
};
export type Reply = {
  retryClarification?: true;
  visualFiles?: VisualFile[];
  visualFailures?: VisualFailure[];
  preview?: z.infer<typeof visualPreview>;
  memoryPressure?: boolean;
  visualDiagnostics?: {
    inputCount: number;
    outputCount: number;
    memoryBytes: number;
    spillBytes: number;
    failedCount: number;
  };
  visualPreviewSupported?: boolean;
  connection?: 'unconfigured' | 'online' | 'busy' | 'maintenance' | 'incompatible' | 'offline';
  endpoint?: string;
  revision?: string;
  metadataSupported?: boolean;
  deletionSupported?: boolean;
  account?: z.infer<typeof accountState>;
  accountSupported?: boolean;
  comparisonSupported?: boolean;
  trialCasesSupported?: boolean;
  repairSupported?: boolean;
  failedRun?: string;
  error?: string;
  custom?: SavedCard[];
  authoring?: boolean;
  picked?: FileChoice[];
  execution?: Execution;
  additionalExecutions?: Execution[];
  failedCase?: number;
  notice?: string;
  catalog?: Card[];
  busy?: boolean;
  files?: Selections;
  folder?: string;
  folders?: Partial<Record<Project, string>>;
  status?: Status;
  output?: string;
  saved?: boolean;
  transfer?: Status['transfer'];
  resumeAt?: number;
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
export type Repair = { failed: string; files: FileChoice[]; card: SavedCard };
