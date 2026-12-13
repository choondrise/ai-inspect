import { useLanguage } from '../shared/language';
import { useState, type ReactNode } from 'react';
import { ArrowLeft, Plus, FlaskConical, ArrowRight } from 'lucide-react';
import { Button } from '../shared/ui';
import { Chat } from '../features/workflows/Authoring';
import { AuthoringProgress } from '../features/workflows/AuthoringProgress';
import { newDraft, type Draft } from '../features/workflows/drafts';
import { type Execution, type SavedCard } from './workflow';
import { Feedback, Results } from './Results';
import type { Task } from './useOperation';
import { LiveTrial } from './LiveTrial';

import type { Repair } from './contract';
export type Conversation = Draft & { repair?: Repair; answers: Record<number, Execution> };
export const blank = (id: number): Conversation => ({ ...newDraft(id), answers: {} });
export function Author({
  draft,
  signIn,
  update,
  fresh,
  task,
  published,
  back,
}: {
  draft: Conversation;
  signIn: ReactNode;
  update: (d: Conversation) => void;
  fresh: () => void;
  task: Task;
  published: () => void;
  back: () => void;
}) {
  const { t } = useLanguage();
  const [prepared, setup] = useState<{ card: SavedCard; source: Execution }>();
  const { messages, answers, attachments } = draft;
  const last = answers[messages.length - 1];
  const examples = Object.values(answers)
    .reverse()
    .find((a) => a.outputs.length && !a.candidate);
  function send(text: string) {
    const sent = [...messages, { role: 'You' as const, text, attachments }];
    const next = { ...draft, messages: sent, attachments: [], draftMessage: '' };
    update(next);
    task.run(
      {
        kind: 'chat',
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
      <Button className="back" tone="quiet" disabled={task.pending} onClick={back}>
        <ArrowLeft size={16} /> {t('Workflows')}
      </Button>
      <AuthoringProgress current="Authoring" />
      <div className="app-heading author-heading">
        <div>
          <h2>{draft.repair ? draft.title : t('Workflow authoring')}</h2>
          <p className={draft.repair ? 'repair-help' : undefined}>
            {draft.repair
              ? t(
                  'Describe the fix. Sending will reuse the failed files and diagnostics. The published version stays active until you approve the repair.',
                )
              : draft.title || t('Describe the document rules, then test them on examples.')}
          </p>
        </div>
        <div className="chat-actions">
          <Button disabled={task.pending} onClick={fresh}>
            <Plus size={16} /> {t('New chat')}
          </Button>
          <Button
            tone="primary"
            disabled={
              task.pending ||
              !last?.outputs.length ||
              !!draft.draftMessage.trim() ||
              !!attachments.length
            }
            onClick={() =>
              last &&
              (last.candidate
                ? setup({ card: last.candidate, source: examples ?? last })
                : task.run({ kind: 'prepare', id: last.id }, (r) => {
                    const reply = r.execution;
                    if (reply?.question)
                      update({
                        ...draft,
                        answers: { ...answers, [messages.length]: reply },
                        messages: [...messages, { role: 'Assistant', text: reply.summary }],
                      });
                    if (r.execution?.candidate)
                      setup({ card: r.execution.candidate, source: last });
                  }))
            }
          >
            <FlaskConical size={17} /> {t('Set up trial')} <ArrowRight size={16} />
          </Button>
        </div>
      </div>
      <div className="author-layout">
        <Chat
          fixedFiles={!!draft.repair}
          key={draft.chatSession}
          initialPrompt={draft.draftMessage}
          messages={messages}
          attachments={attachments}
          busy={task.pending}
          turn={task.kind === 'chat' ? 'running' : 'idle'}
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
          filesFor={(_, i) => answers[i] && <Results chat task={task} result={answers[i]} />}
          feedback={
            task.kind === 'pick' ? null : (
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
