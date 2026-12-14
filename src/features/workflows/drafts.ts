import type { Attachment, Message, ReplyFiles, Turn } from './Authoring';
import type { TrialConfiguration } from './TrialSetup';

type TrialState =
  | {
      stage: 'published';
      configuration: TrialConfiguration;
      files: ReplyFiles;
      checkTables: boolean;
    }
  | { stage: 'unprepared'; configuration?: never }
  | { stage: 'preparing'; configuration?: never }
  | { stage: 'setup'; configuration?: TrialConfiguration }
  | {
      stage: 'generating' | 'checking' | 'review';
      configuration: TrialConfiguration;
    };

export function newDraft(id: number, messages: Message[] = [], failedTrial = false) {
  return {
    id,
    title: '',
    messages,
    draftMessage: '',
    attachments: [] as Attachment[],
    turn: 'idle' as Turn,
    checkTables: true,
    comparisonChoice: undefined as import('./comparison').Rule[] | undefined,
    failedTrial,
    inlineTrial: false,
    trialReady: messages.length > 0,
    trial: { stage: 'unprepared' } as TrialState,
    activityStart: 0,
    activityDone: false,
    chatSession: 0,
  };
}
export type Draft = ReturnType<typeof newDraft>;

export function draftTitle(draft: Draft) {
  const first = draft.messages[0]?.text || draft.draftMessage.trim() || draft.attachments[0]?.name;
  return draft.title || first?.replace(/\s+/g, ' ').slice(0, 60) || 'New chat';
}
export function hasContent(draft: Draft) {
  return Boolean(
    draft.messages.length || draft.attachments.length || draft.draftMessage.trim() || draft.title,
  );
}
export function switchDraft(drafts: Draft[], next: Draft) {
  return [next, ...drafts.filter((item) => item.id !== next.id && hasContent(item))];
}
export function updateDraft(drafts: Draft[], id: number, change: Partial<Draft>) {
  return drafts.map((item) => (item.id === id ? { ...item, ...change } : item));
}
