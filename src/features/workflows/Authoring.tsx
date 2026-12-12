import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowDownToLine,
  ArrowRight,
  Check,
  CircleAlert,
  Paperclip,
  Send,
  Sparkles,
  Square,
  UserRound,
  X,
} from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '../../shared/ui';
import { documentExtensions, FileTypeIcon, isSupportedFilename } from './FileTypeIcon';
import type { Check as TrialCheck, OutputKind } from './model';
import type { SaveRequest } from './SaveFile';
import { createDemoArchive, createDemoFile, demoOutput } from './simulated-documents';
import type { TrialConfiguration } from './TrialSetup';

export type Attachment = { id: string; name: string };
export type ReplyFiles = { date: string; kinds: readonly OutputKind[] };
export type Message =
  | { role: 'You'; text: string; attachments?: Attachment[] }
  | { role: 'Assistant'; text: string; files?: ReplyFiles };
export type Turn = 'idle' | 'running' | 'stopped';

const promptSchema = z.object({ message: z.string().trim().min(1) });
type Prompt = z.infer<typeof promptSchema>;

function AttachmentList<Id extends string | number>({
  attachments,
  label = 'Attached files',
  onRemove,
}: {
  attachments: readonly { id: Id; name: string }[];
  label?: string;
  onRemove?: (id: Id) => void;
}) {
  if (!attachments.length) return null;

  return (
    <ul className="attachments" aria-label={label}>
      {attachments.map((attachment) => (
        <li key={attachment.id}>
          <FileTypeIcon filename={attachment.name} />
          <span>{attachment.name}</span>
          {onRemove && (
            <button
              type="button"
              aria-label={`Remove ${attachment.name}`}
              onClick={() => onRemove(attachment.id)}
            >
              <X size={14} />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function AssistantFiles({
  files,
  saving,
  onSave,
}: {
  files: ReplyFiles;
  saving: boolean;
  onSave: (request: SaveRequest) => void;
}) {
  const outputs = files.kinds.map((kind, index) => demoOutput(kind, files.date, index));
  const archive = outputs.length > 3;
  const downloads = archive
    ? [{ name: `Assistant files - ${files.date}.zip`, create: () => createDemoArchive(outputs) }]
    : outputs.map((output) => ({ name: output.name, create: () => createDemoFile(output) }));

  return (
    <ul className="assistant-files" aria-label="Files from the assistant">
      {downloads.map((download) => (
        <li className="assistant-file" key={download.name}>
          <FileTypeIcon filename={download.name} />
          <div className="assistant-file-details">
            <span>{download.name}</span>
            {archive && <small>{outputs.length} files</small>}
          </div>
          <Button
            className="assistant-file-download"
            aria-label={`Download ${download.name}`}
            title={`Download ${download.name}`}
            disabled={saving}
            onClick={() => onSave(download)}
          >
            <ArrowDownToLine size={16} aria-hidden="true" />
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function Chat({
  messages,
  attachments,
  turn,
  trialRunning,
  initialPrompt,
  onDraftChange,
  onSend,
  onStop,
  onAttach,
  onRemove,
  onSave,
  saving,
}: {
  messages: Message[];
  attachments: Attachment[];
  turn: Turn;
  trialRunning: boolean;
  initialPrompt: string;
  onDraftChange: (text: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
  onAttach: (names: string[]) => void;
  onRemove: (id: string) => void;
  onSave: (request: SaveRequest) => void;
  saving: boolean;
}) {
  const attachmentId = useId();
  const attachmentInput = useRef<HTMLInputElement>(null);
  const [pointerFocus, setPointerFocus] = useState(false);
  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<Prompt>({
    resolver: zodResolver(promptSchema),
    defaultValues: { message: initialPrompt },
  });
  const draft = useWatch({ control, name: 'message' });
  const conversationRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const conversation = conversationRef.current;
    if (conversation) conversation.scrollTop = conversation.scrollHeight;
  }, [messages, turn]);

  function send({ message }: Prompt) {
    if (trialRunning) return;
    onSend(message);
    reset({ message: '' });
  }

  return (
    <section className="conversation">
      <div className="conversation-history">
        <div
          className="message-list"
          ref={conversationRef}
          role="log"
          aria-label="Conversation"
          tabIndex={0}
        >
          {messages.length === 0 && (
            <div className="message message-assistant">
              <span className="message-icon" aria-hidden="true">
                <Sparkles size={16} />
              </span>
              <div className="message-bubble">
                <strong>Start with a workflow goal</strong>
                <p>
                  Describe the inputs, the changes to make, and what the finished document should
                  contain.
                </p>
              </div>
            </div>
          )}
          {messages.map((message, index) => (
            <div
              className={`message message-${message.role === 'You' ? 'user' : 'assistant'}`}
              key={index}
            >
              <span className="message-icon" aria-hidden="true">
                {message.role === 'You' ? <UserRound size={16} /> : <Sparkles size={16} />}
              </span>
              <div className="message-body">
                {message.role === 'You' && message.attachments && (
                  <AttachmentList attachments={message.attachments} />
                )}
                <div className="message-bubble">
                  <strong>{message.role}</strong>
                  <p>{message.text}</p>
                </div>
                {message.role === 'Assistant' && message.files && (
                  <AssistantFiles files={message.files} saving={saving} onSave={onSave} />
                )}
              </div>
            </div>
          ))}
          {turn === 'running' && (
            <div className="message message-assistant" role="status">
              <span className="message-icon" aria-hidden="true">
                <Sparkles size={16} />
              </span>
              <div className="message-bubble">
                <span>Drafting workflow…</span>
                <div className="typing-indicator" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            </div>
          )}
          {turn === 'stopped' && (
            <div className="notice" role="status">
              Turn stopped. You can continue the conversation.
            </div>
          )}
        </div>
      </div>
      {messages.length === 0 && (
        <Button
          className="example-prompt"
          tone="quiet"
          onClick={() => {
            const example =
              'Update the inspection template using Excel progress values. Keep the existing images.';
            setValue('message', example, { shouldValidate: true });
            onDraftChange(example);
          }}
        >
          Use an example prompt
        </Button>
      )}
      <form
        className="composer"
        onSubmit={(event) => {
          void handleSubmit(send)(event);
        }}
      >
        <AttachmentList attachments={attachments} onRemove={onRemove} />
        <label className="sr-only" htmlFor={`${attachmentId}-message`}>
          Message
        </label>
        {errors.message && (
          <span className="field-error" id={`${attachmentId}-error`} role="alert">
            Enter a message to continue.
          </span>
        )}
        <div className="composer-row">
          <Button
            className="button-icon"
            aria-label="Attach files"
            title="Attach files"
            onClick={() => attachmentInput.current?.click()}
          >
            <Paperclip size={16} aria-hidden="true" />
          </Button>
          <input
            ref={attachmentInput}
            hidden
            type="file"
            aria-label="Attach files"
            accept={documentExtensions}
            multiple
            onChange={(event) => {
              const names = Array.from(event.target.files ?? [], (file) => file.name).filter(
                isSupportedFilename,
              );
              onAttach(names);
              event.target.value = '';
            }}
          />
          <div className="composer-input">
            <div className="composer-measure" aria-hidden="true">{`${draft} `}</div>
            <textarea
              id={`${attachmentId}-message`}
              {...register('message', {
                onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) =>
                  onDraftChange(event.target.value),
              })}
              aria-invalid={Boolean(errors.message)}
              aria-describedby={errors.message ? `${attachmentId}-error` : undefined}
              placeholder="Describe or refine the workflow…"
              rows={1}
              data-pointer-focus={pointerFocus || undefined}
              onPointerDown={(event) => {
                if (event.button === 0) setPointerFocus(true);
              }}
              onBlur={() => setPointerFocus(false)}
              onKeyDown={(event) => {
                if (
                  event.key !== 'Enter' ||
                  event.shiftKey ||
                  event.altKey ||
                  event.ctrlKey ||
                  event.metaKey ||
                  event.nativeEvent.isComposing
                )
                  return;
                event.preventDefault();
                if (turn !== 'running' && !trialRunning) event.currentTarget.form?.requestSubmit();
              }}
            />
          </div>
          {turn === 'running' ? (
            <Button className="button-icon" aria-label="Stop" title="Stop" onClick={onStop}>
              <Square size={15} aria-hidden="true" />
            </Button>
          ) : (
            <Button
              className="button-icon"
              tone="primary"
              type="submit"
              aria-label="Send"
              title={trialRunning ? 'Wait for the trial to finish before sending' : 'Send'}
              disabled={trialRunning}
            >
              <Send size={16} aria-hidden="true" />
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}

export function Trial({
  checks,
  configuration,
  published,
  onPublish,
  onDownload,
  onRefine,
  saving,
  onReturn,
}: {
  checks: TrialCheck[];
  configuration: TrialConfiguration;
  published: boolean;
  onPublish: (override: boolean) => void;
  onDownload: () => void;
  onRefine: () => void;
  saving: boolean;
  onReturn: () => void;
}) {
  const passed = checks.filter((check) => check.passed).length;
  const [confirming, setConfirming] = useState(false);
  const criticalMismatch = checks.some((check) => check.critical && !check.passed);
  return (
    <section className="trial-layout" aria-label="Trial results">
      <div className="result-tools">
        <div>
          <strong>
            {passed} of {checks.length} checks passed
          </strong>
          <p className="hint">Simulated checks · Review the files before publishing.</p>
        </div>
        <Button onClick={onDownload} disabled={saving}>
          <ArrowDownToLine size={16} />{' '}
          {configuration.references.length > 1 ? 'Save trial outputs (ZIP)' : 'Save trial output'}
        </Button>
      </div>
      <div className="trial-reference">
        <strong>Test inputs</strong>
        <AttachmentList attachments={configuration.testFiles} label="Test inputs" />
        <strong>Output and reference pairs</strong>
        <ul className="trial-reference-pairs" aria-label="Compared outputs and references">
          {configuration.references.map((reference) => (
            <li key={reference.output}>
              <span className="file-chip">
                <FileTypeIcon filename={reference.output} />
                <span>{reference.output}</span>
              </span>
              <ArrowRight size={16} aria-hidden="true" />
              <span className="file-chip">
                <span className="sr-only">Reference</span>
                <FileTypeIcon filename={reference.name} />
                <span>{reference.name}</span>
                {reference.fileId === undefined && <small>Assistant</small>}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <ul className="checks">
        {checks.map((check) => (
          <li key={check.label}>
            <span className="check-icon">
              {check.passed ? <Check size={17} /> : <CircleAlert size={17} />}
            </span>
            <div>
              <strong>{check.label}</strong>
              <p>{check.detail}</p>
            </div>
            <span className="tag">
              {check.passed ? 'Passed' : check.critical ? 'Critical mismatch' : 'Mismatch'}
            </span>
          </li>
        ))}
      </ul>
      {criticalMismatch && !published && (
        <div className="notice" role="alert">
          A critical check failed. Refine the workflow in chat or publish with the mismatch.
        </div>
      )}
      {published && (
        <p role="status">
          {criticalMismatch
            ? 'Published with a critical mismatch.'
            : 'Workflow published to the catalog.'}
        </p>
      )}
      <div className="form-actions trial-footer">
        {confirming && !published ? (
          <>
            <strong>Publish despite the critical mismatch?</strong>
            <Button onClick={() => setConfirming(false)}>Cancel</Button>
            <Button tone="primary" onClick={() => onPublish(true)}>
              Publish anyway
            </Button>
          </>
        ) : (
          <>
            <Button onClick={onReturn}>
              {published ? 'View workflow catalog' : 'Back to trial setup'}
            </Button>
            {!published && (
              <>
                <Button tone={criticalMismatch ? 'primary' : 'default'} onClick={onRefine}>
                  Refine in chat
                </Button>
                {criticalMismatch ? (
                  <Button onClick={() => setConfirming(true)}>Override and publish</Button>
                ) : (
                  <Button tone="primary" onClick={() => onPublish(false)}>
                    <Check size={17} /> Approve and publish workflow
                  </Button>
                )}
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
