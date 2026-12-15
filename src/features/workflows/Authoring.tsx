import { Differences } from './TrialDifferences';
import { useLanguage } from '../../shared/language';
import { StopReply } from '../../shared/StopReply';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowDownToLine,
  ArrowRight,
  Check,
  CircleAlert,
  Paperclip,
  Send,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { Support } from './Support';
import { Button } from '../../shared/ui';
import { documentExtensions, FileTypeIcon, isSupportedFilename } from './FileTypeIcon';
import type { Check as TrialCheck, OutputKind } from './model';
import type { ReactNode } from 'react';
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
  label,
  onRemove,
}: {
  attachments: readonly { id: Id; name: string }[];
  label?: string;
  onRemove?: (id: Id) => void;
}) {
  const { t } = useLanguage();
  if (!attachments.length) return null;

  return (
    <ul className="attachments" aria-label={label ?? t('Attached files')}>
      {attachments.map((attachment) => (
        <li key={attachment.id}>
          <FileTypeIcon filename={attachment.name} />
          <span>{attachment.name}</span>
          {onRemove && (
            <button
              type="button"
              aria-label={`${t('Remove')} ${attachment.name}`}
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
  filesFor,
  fixedFiles,
  pick,
  feedback,
  replyStatus,
  replyAction,
  upload,
  busy = false,
}: {
  messages: Message[];
  attachments: Attachment[];
  turn: Turn;
  trialRunning: boolean;
  initialPrompt: string;
  onDraftChange: (text: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
  onAttach?: (names: string[]) => void;
  onRemove: (id: string) => void;
  filesFor: (message: Message, index: number) => ReactNode;
  fixedFiles?: boolean;
  pick?: () => void;
  feedback?: ReactNode;
  replyStatus?: ReactNode;
  replyAction?: ReactNode;
  upload?: number | undefined;
  busy?: boolean;
}) {
  const { t } = useLanguage();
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
    if (trialRunning || busy || turn === 'running') return;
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
          aria-label={t('Conversation')}
          tabIndex={0}
        >
          {messages.length === 0 && (
            <div className="message message-assistant">
              <span className="message-icon" aria-hidden="true">
                <Sparkles size={16} />
              </span>
              <div className="message-bubble">
                <strong>{t('Start with a workflow goal')}</strong>
                <p>
                  {t(
                    'Describe the inputs, the changes to make, and what the finished document should contain.',
                  )}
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
                  <div className="message-author">
                    <strong>{t(message.role)}</strong>
                    {message.role === 'Assistant' && <Support report />}
                  </div>
                  <p>{message.text}</p>
                </div>
                {message.role === 'Assistant' && filesFor(message, index)}
              </div>
            </div>
          ))}
          {turn === 'running' && replyStatus}
          {turn === 'stopped' && (
            <div className="notice" role="status">
              {t('Turn stopped. You can continue the conversation.')}
            </div>
          )}
        </div>
      </div>
      {messages.length === 0 && (
        <Button
          className="example-prompt"
          disabled={busy}
          tone="quiet"
          onClick={() => {
            const example = t(
              'Update the inspection template using Excel progress values. Keep the existing images.',
            );
            setValue('message', example, { shouldValidate: true });
            onDraftChange(example);
          }}
        >
          {t('Use an example prompt')}
        </Button>
      )}
      {feedback}
      <form
        className="composer"
        onSubmit={(event) => {
          void handleSubmit(send)(event);
        }}
      >
        <AttachmentList attachments={attachments} onRemove={onRemove} />
        <label className="sr-only" htmlFor={`${attachmentId}-message`}>
          {t('Message')}
        </label>
        {errors.message && (
          <span className="field-error" id={`${attachmentId}-error`} role="alert">
            {t('Enter a message to continue.')}
          </span>
        )}
        <div className="composer-row">
          <Button
            className="button-icon"
            aria-label={t('Attach files')}
            title={t('Attach files')}
            disabled={busy || fixedFiles}
            onClick={pick ?? (() => attachmentInput.current?.click())}
          >
            <Paperclip size={16} aria-hidden="true" />
          </Button>
          <input
            ref={attachmentInput}
            hidden
            type="file"
            aria-label={t('Attach files')}
            accept={documentExtensions}
            multiple
            onChange={(event) => {
              const names = Array.from(event.target.files ?? [], (file) => file.name).filter(
                isSupportedFilename,
              );
              onAttach?.(names);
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
              placeholder={t('Describe or refine the workflow…')}
              rows={1}
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="off"
              disabled={busy}
              maxLength={pick ? 12000 : undefined}
              onInput={() => setPointerFocus(true)}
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
            (replyAction ?? <StopReply onStop={onStop} />)
          ) : (
            <Button
              className="button-icon"
              tone="primary"
              type="submit"
              aria-label={t('Send')}
              title={trialRunning ? t('Wait for the trial to finish before sending') : t('Send')}
              disabled={trialRunning || busy}
            >
              <Send size={16} aria-hidden="true" />
            </Button>
          )}
        </div>
        {upload !== undefined && (
          <progress
            className="upload-line"
            aria-label={t('Uploading files')}
            value={upload}
            max={100}
          />
        )}
      </form>
    </section>
  );
}

export function Trial({
  suiteMismatch,
  rules,
  checks,
  configuration,
  reviewHint = 'Simulated checks · Review the files before publishing.',
  published,
  blockOverride,
  onPublish,
  onDownload,
  onFix,
  onRefine,
  saving,
  onReturn,
}: {
  rules?: ReactNode;
  checks: TrialCheck[];
  suiteMismatch?: boolean;
  configuration: TrialConfiguration;
  reviewHint?: string;
  published: boolean;
  blockOverride?: boolean;
  onPublish: (override: boolean) => void;
  onDownload: () => void;
  onFix?: (() => void) | undefined;
  onRefine: () => void;
  saving: boolean;
  onReturn: () => void;
}) {
  const { t, locale } = useLanguage();
  const passed = checks.filter((check) => check.passed).length;
  const [confirming, setConfirming] = useState(false);
  const caseMismatch = checks.some((check) => check.critical && !check.passed);
  const criticalMismatch = suiteMismatch || caseMismatch;
  return (
    <section className="trial-layout" aria-label={t('Trial results')}>
      <div className="result-tools">
        <div>
          <strong>
            {passed} {t('of')} {checks.length} {t('checks passed')}
          </strong>
          <p className="hint">{reviewHint}</p>
        </div>
        <Button onClick={onDownload} disabled={saving}>
          <ArrowDownToLine size={16} />{' '}
          {configuration.references.length > 1
            ? t('Save trial outputs (ZIP)')
            : t('Save trial output')}
        </Button>
      </div>
      <div className="trial-reference">
        <strong>{t('Test inputs')}</strong>
        <AttachmentList attachments={configuration.testFiles} label={t('Test inputs')} />
        <strong>{t('Output and reference pairs')}</strong>
        <ul className="trial-reference-pairs" aria-label={t('Compared outputs and references')}>
          {configuration.references.map((reference) => (
            <li key={reference.output}>
              <span className="file-chip">
                <FileTypeIcon filename={reference.output} />
                <span>{reference.output}</span>
              </span>
              <ArrowRight size={16} aria-hidden="true" />
              <span className="file-chip">
                <span className="sr-only">{t('Reference')}</span>
                <FileTypeIcon filename={reference.name} />
                <span>{reference.name}</span>
                {reference.fileId === undefined && <small>{t('Assistant')}</small>}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <ul className="checks">
        {checks.map((check, index) => (
          <li key={check.label} data-failed={!check.passed}>
            <span className="check-icon">
              {check.passed ? <Check size={17} /> : <CircleAlert size={17} />}
            </span>
            <div>
              {index === 0 && rules ? (
                rules
              ) : (
                <>
                  <strong>{check.label}</strong>
                  <p>{check.detail}</p>
                  {check.evidence && <Differences pair={check.evidence} />}
                </>
              )}
            </div>
            <span className="tag">
              {check.passed ? t('Passed') : check.critical ? t('Critical mismatch') : t('Mismatch')}
            </span>
          </li>
        ))}
      </ul>
      {criticalMismatch && !published && (
        <div className="notice" role="alert">
          {!caseMismatch
            ? t('This case passed. Review the other cases with mismatches before publishing.')
            : blockOverride
              ? locale === 'hr'
                ? 'Popravak možete objaviti tek kada sve provjere prođu. Pregledajte referentne datoteke ili doradite postupak u razgovoru.'
                : 'All checks must pass before publishing a repair. Review your references or refine the workflow in chat.'
              : t(
                  'A critical check failed. Refine the workflow in chat or publish with the mismatch.',
                )}
        </div>
      )}
      {published && (
        <p role="status">
          {criticalMismatch
            ? t('Published with a critical mismatch.')
            : t('Workflow published to the catalog.')}
        </p>
      )}
      <div className="form-actions trial-footer">
        <div className="form-actions">
          {confirming && !published ? (
            <>
              <strong>{t('Publish despite the critical mismatch?')}</strong>
              <Button onClick={() => setConfirming(false)}>{t('Cancel')}</Button>
              <Button tone="primary" onClick={() => onPublish(true)}>
                {t('Publish anyway')}
              </Button>
            </>
          ) : (
            <>
              <Button onClick={onReturn}>
                {published ? t('View workflow catalog') : t('Back to trial setup')}
              </Button>
              {!published && (
                <>
                  {criticalMismatch && onFix ? (
                    <Button
                      tone="primary"
                      onClick={onFix}
                      title={t('Review the message in chat before sending.')}
                    >
                      <Sparkles size={16} aria-hidden="true" />
                      {t('Fix with AI')}
                    </Button>
                  ) : (
                    <Button tone={criticalMismatch ? 'primary' : 'default'} onClick={onRefine}>
                      {t('Refine in chat')}
                    </Button>
                  )}
                  {criticalMismatch ? (
                    <Button disabled={blockOverride} onClick={() => setConfirming(true)}>
                      {t('Override and publish')}
                    </Button>
                  ) : (
                    <Button tone="primary" onClick={() => onPublish(false)}>
                      <Check size={17} /> {t('Approve and publish workflow')}
                    </Button>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
