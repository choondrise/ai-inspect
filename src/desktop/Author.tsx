import { StopReply } from '../shared/StopReply';
import { AuthoringProgress } from '../features/workflows/AuthoringProgress';
import { useLayoutEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Sparkles, UserRound, Send, Paperclip, X } from 'lucide-react';
import { Button } from '../shared/ui';
import { FileTypeIcon } from '../features/workflows/FileTypeIcon';
import { newDraft, type Draft } from '../features/workflows/drafts';
import { message, type Execution, type SavedCard } from './workflow';
import { Feedback, Results } from './Results';
import type { Task } from './useOperation';
import { RunCustom } from './RunCustom';
export type Conversation = Draft & { answers: Record<number, Execution> };
export const blank = (id: number): Conversation => ({ ...newDraft(id), answers: {} });
function Chips({ files, remove }: { files: Draft['attachments']; remove?: (id: string) => void }) {
  return (
    <div className="attachments">
      {files.map((f) => (
        <span className="file-chip" key={f.id}>
          <FileTypeIcon filename={f.name} />
          {f.name}
          {remove && (
            <button type="button" aria-label={'Remove ' + f.name} onClick={() => remove(f.id)}>
              <X size={14} />
            </button>
          )}
        </span>
      ))}
    </div>
  );
}
export function Author({
  draft,
  update,
  fresh,
  task,
  published,
}: {
  draft: Conversation;
  update: (d: Conversation) => void;
  fresh: () => void;
  task: Task;
  published: () => void;
}) {
  const [card, setup] = useState<SavedCard>();
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
  } = useForm<{ text: string }>({
    resolver: zodResolver(message),
    defaultValues: { text: draft.draftMessage },
  });
  const text = useWatch({ control, name: 'text' });
  const list = useRef<HTMLDivElement>(null);
  const { messages, answers, attachments } = draft;
  const last = answers[messages.length - 1];
  useLayoutEffect(() => {
    const transcript = list.current;
    if (!transcript) return;
    const bottom = () => {
      transcript.scrollTop = transcript.scrollHeight;
    };
    bottom();
    let following = true;
    const onScroll = () => {
      following = transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight < 3;
    };
    const observer = new ResizeObserver(() => {
      if (following) bottom();
    });
    observer.observe(transcript);
    transcript.addEventListener('scroll', onScroll);
    return () => {
      observer.disconnect();
      transcript.removeEventListener('scroll', onScroll);
    };
  }, [messages.length, task.kind, card]);
  if (card)
    return (
      <RunCustom
        trial
        card={card}
        task={task}
        back={() => {
          task.reset();
          setup(undefined);
        }}
        published={published}
      />
    );
  function send({ text }: { text: string }) {
    const sent = [...messages, { role: 'You' as const, text, attachments }];
    const next = { ...draft, messages: sent, attachments: [], draftMessage: '' };
    update(next);
    reset({ text: '' });
    task.run(
      {
        kind: 'chat',
        text,
        files: attachments.map((f) => f.id),
        ...(last ? { parent: last.id } : {}),
      },
      (r) => {
        const answer = r.execution!;
        update({
          ...next,
          answers: { ...answers, [sent.length]: answer },
          messages: [...sent, { role: 'Assistant', text: answer.summary }],
        });
      },
      () => {
        update(draft);
        reset({ text });
      },
    );
  }
  const field = register('text');
  return (
    <main className="app-main app-main-chat">
      <div className="app-heading author-heading">
        <div>
          <h2>Workflow authoring</h2>
          <p>Describe the changes and attach example documents.</p>
        </div>
        <div className="chat-actions">
          <Button disabled={task.pending} onClick={fresh}>
            New chat
          </Button>
          <Button
            tone="primary"
            disabled={
              task.pending || !last?.outputs.length || !!text.trim() || !!attachments.length
            }
            onClick={() =>
              last &&
              task.run({ kind: 'prepare', id: last.id }, (r) => setup(r.execution?.candidate))
            }
          >
            Set up trial
          </Button>
        </div>
      </div>
      <AuthoringProgress current="Authoring" />
      <div
        className="message-list live-messages"
        ref={list}
        role="log"
        aria-label="Conversation"
        tabIndex={0}
      >
        {!messages.length && (
          <p className="hint">
            Start with a workflow goal. You can ask questions before choosing files.
          </p>
        )}
        {messages.map((m, i) => (
          <div
            className={m.role === 'You' ? 'message message-user' : 'message message-assistant'}
            key={i}
          >
            <span className="message-icon">
              {m.role === 'You' ? <UserRound size={16} /> : <Sparkles size={16} />}
            </span>
            <div className="message-body">
              {m.role === 'You' && m.attachments?.length ? <Chips files={m.attachments} /> : null}
              <div className="message-bubble">
                <strong>{m.role}</strong>
                <p>{m.text}</p>
              </div>
              {answers[i] && <Results chat task={task} result={answers[i]} />}
            </div>
          </div>
        ))}
        {task.kind === 'chat' && (
          <div className="message message-assistant" role="status" aria-label="Generating reply">
            <Sparkles size={16} />
            <div className="typing-indicator">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
      </div>
      <Feedback task={task} />
      <form
        className="composer"
        onSubmit={(event) => {
          if (task.pending) {
            event.preventDefault();
            return;
          }
          void handleSubmit(send)(event);
        }}
      >
        {attachments.length > 0 && (
          <Chips
            files={attachments}
            remove={(id) =>
              !task.pending &&
              update({ ...draft, attachments: attachments.filter((f) => f.id !== id) })
            }
          />
        )}
        {errors.text && <span role="alert">Enter a message.</span>}
        <div className="composer-row">
          <Button
            className="button-icon"
            aria-label="Attach files"
            title="Attach files"
            disabled={task.pending}
            onClick={() =>
              task.run({ kind: 'pick', multiple: true }, (r) =>
                update({ ...draft, attachments: [...attachments, ...(r.picked ?? [])] }),
              )
            }
          >
            <Paperclip size={17} />
          </Button>
          <div className="composer-input">
            <div className="composer-measure" aria-hidden="true">
              {text + ' '}
            </div>
            <textarea
              rows={1}
              placeholder="Describe or refine the workflow…"
              aria-label="Message"
              {...field}
              maxLength={12000}
              disabled={task.pending}
              aria-invalid={!!errors.text}
              onChange={(event) => {
                void field.onChange(event);
                update({ ...draft, draftMessage: event.target.value });
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
          </div>
          {task.kind === 'chat' ? (
            <StopReply onStop={() => void window.inspect.stop({})} />
          ) : (
            <Button
              tone="primary"
              className="button-icon"
              type="submit"
              disabled={task.pending}
              aria-label="Send"
              title="Send"
            >
              <Send size={17} />
            </Button>
          )}
        </div>
      </form>
    </main>
  );
}
