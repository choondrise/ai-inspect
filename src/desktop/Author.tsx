import { correctionDraft } from '../features/workflows/differences';
import type { TrialConfiguration } from '../features/workflows/TrialSetup';
import type { Rule } from '../features/workflows/comparison';
import { useLanguage } from '../shared/language';
import { LiveActivity } from './LiveActivity';
import { OpenReply } from '../shared/ActivityPanel';
import { TrialInputs } from './TrialInputs';
import { useState, type ReactNode } from 'react';
import { Chat } from '../features/workflows/Authoring';
import { AuthoringHeader } from '../features/workflows/AuthoringLayout';
import { newDraft, type Draft } from '../features/workflows/drafts';
import { type Execution, type SavedCard } from './workflow';
import { Feedback, Results } from './Results';
import type { Task } from './useOperation';
import { LiveTrial } from './LiveTrial';

import type { Repair } from './contract';
export type Conversation = Draft & {
  correcting?: boolean;
  retry?: import('./trialRetry').Retry;
  repair?: Repair;
  answers: Record<number, Execution>;
};
export const blank = (id: number): Conversation => ({ ...newDraft(id), answers: {} });
export function Author({
  trialCasesSupported,
  comparisonSupported,
  draft,
  signIn,
  update,
  fresh,
  task,
  published,
  back,
}: {
  trialCasesSupported: boolean;
  comparisonSupported: boolean;
  draft: Conversation;
  signIn: ReactNode;
  update: (d: Conversation) => void;
  fresh: () => void;
  task: Task;
  published: () => void;
  back: () => void;
}) {
  const { locale } = useLanguage();
  const [prepared, setup] = useState<{ card: SavedCard; source: Execution }>();
  const { messages, answers, attachments } = draft;
  const last = answers[messages.length - 1];
  const examples = Object.values(answers)
    .reverse()
    .find((a) => a.outputs.length && !a.candidate);
  const [choosing, choose] = useState(false);
  const files = messages.flatMap((m) =>
    m.role === 'You' ? (m.attachments?.map((f) => f.name) ?? []) : [],
  );
  function prepare(inputIndexes?: number[]) {
    choose(false);
    if (!last) return;
    task.run({ kind: 'prepare', id: last.id, ...(inputIndexes ? { inputIndexes } : {}) }, (r) => {
      const reply = r.execution;
      if (reply?.question)
        update({
          ...draft,
          answers: { ...answers, [messages.length]: reply },
          messages: [...messages, { role: 'Assistant', text: reply.summary }],
        });
      if (r.execution?.candidate) setup({ card: r.execution.candidate, source: last });
    });
  }
  function send(text: string) {
    const sent = [...messages, { role: 'You' as const, text, attachments }];
    const next = { ...draft, correcting: false, messages: sent, attachments: [], draftMessage: '' };
    update(next);
    task.run(
      {
        kind: 'chat',
        ...(draft.correcting && !attachments.length && trialCasesSupported && last
          ? { originalInputs: true as const }
          : {}),
        text,
        files: attachments.map((f) => f.id),
        ...(last ? { parent: last.id } : draft.repair ? { repair: draft.repair.failed } : {}),
      },
      (r) => {
        const answer = r.execution!;
        if (answer.candidate && examples) setup({ card: answer.candidate, source: examples });
        update({
          ...next,
          answers: { ...answers, [sent.length]: answer },
          messages: [...sent, { role: 'Assistant', text: answer.summary }],
        });
      },
      () => update({ ...draft, chatSession: draft.chatSession + 1 }),
    );
  }
  if (prepared || (last && task.kind === 'prepare'))
    return (
      <LiveTrial
        key={prepared?.card.id ?? 'preparing'}
        retry={draft.retry}
        fix={(runs: Execution[], configs: TrialConfiguration[], rules: Rule[]) => {
          if (!prepared || task.pending) return;
          const prompt = correctionDraft(
            runs.map((run) => run.review?.pairs ?? []),
            locale,
          );
          task.reset();
          setup(undefined);
          update({
            ...draft,
            correcting: true,
            retry: { configs, rules, card: prepared.card },
            draftMessage: prompt,
            chatSession: draft.chatSession + 1,
          });
        }}
        trialCasesSupported={trialCasesSupported}
        comparisonSupported={comparisonSupported}
        repair={draft.repair}
        task={task}
        card={prepared?.card}
        source={prepared?.source ?? last!}
        catalog={back}
        back={() => {
          task.reset();
          setup(undefined);
        }}
        published={published}
      />
    );
  return (
    <main className="app-main app-main-chat">
      <AuthoringHeader
        onBack={back}
        title={draft.title}
        repair={!!draft.repair}
        busy={task.pending}
        onNewChat={fresh}
        trialDisabled={!last?.outputs.length || !!draft.draftMessage.trim() || !!attachments.length}
        onTrial={() => {
          if (!last) return;
          if (last.candidate) setup({ card: last.candidate, source: examples ?? last });
          else if (!draft.repair && files.length > 1) choose(true);
          else prepare();
        }}
      />
      {choosing && <TrialInputs files={files} close={() => choose(false)} prepare={prepare} />}
      <div className="author-layout">
        <Chat
          fixedFiles={!!draft.repair}
          key={draft.chatSession}
          initialPrompt={draft.draftMessage}
          messages={messages}
          attachments={attachments}
          busy={task.pending}
          turn={task.kind === 'chat' ? 'running' : 'idle'}
          replyStatus={<LiveActivity task={task} screen="replyWait" />}
          replyAction={task.completed ? <OpenReply open={task.openCompleted} /> : undefined}
          trialRunning={false}
          onDraftChange={(draftMessage) => update({ ...draft, draftMessage })}
          onSend={send}
          onStop={() => void window.inspect.stop({})}
          pick={() =>
            task.run({ kind: 'pick', multiple: true }, (r) =>
              update({ ...draft, attachments: [...attachments, ...(r.picked ?? [])] }),
            )
          }
          onRemove={(id) =>
            !task.pending &&
            update({ ...draft, attachments: attachments.filter((f) => f.id !== id) })
          }
          filesFor={(_, i) => answers[i] && <Results task={task} result={answers[i]} />}
          feedback={
            task.kind === 'pick' || task.kind === 'chat' ? null : (
              <>
                <Feedback task={task} />
                {signIn}
              </>
            )
          }
          upload={task.upload}
        />
      </div>
    </main>
  );
}
