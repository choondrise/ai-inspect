import { useLanguage } from '../shared/language';
import { AppDialog } from '../features/workflows/AppDialog';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { X } from 'lucide-react';
import { Button } from '../shared/ui';
import { FileTypeIcon } from '../features/workflows/FileTypeIcon';
import { Feedback, Results } from './Results';
import { type SavedCard, type Execution } from './workflow';
import type { Task } from './useOperation';
import type { FileChoice } from './contract';

const selected = z.object({ name: z.string(), id: z.uuid(), modified: z.number() });
export function RunCustom({
  card,
  task,
  back,
  restored,
  supported,
  onFix,
}: {
  supported: boolean;
  onFix: (failed: string, files: FileChoice[]) => void;
  card: SavedCard;
  task: Task;
  back: () => void;
  restored: () => void;
}) {
  const { t, message } = useLanguage();
  const [confirm, ask] = useState(false);
  const title = useId();
  const [result, setResult] = useState<Execution>();
  const [folder, setFolder] = useState('');
  const uniqueTypes =
    new Set(card.inputs.map((input) => input.name.split('.').at(-1)?.toLowerCase())).size ===
    card.inputs.length;
  function suggest(choose: boolean) {
    task.run(
      { kind: 'suggest', id: card.id, definitionHash: card.definitionHash, choose },
      (r) => {
        if (r.picked && r.folder) {
          setFolder(r.folder);
          setValue('files', r.picked, { shouldValidate: true });
        }
      },
      () => setValue('files', []),
    );
  }
  const slots = [
    ...card.inputs.map((slot, i) => ({
      name: slot.name,
      label: t('Input') + ' ' + (i + 1) + ' · ' + (slot.original ?? slot.name),
    })),
  ];
  const schema = z
    .object({ files: z.array(selected).length(slots.length) })
    .superRefine(({ files }, ctx) => {
      files.forEach((f, i) => {
        const expected = slots[i]?.name.split('.').at(-1)?.toLowerCase();
        if (expected && f.name.split('.').at(-1)?.toLowerCase() !== expected)
          ctx.addIssue({
            code: 'custom',
            path: ['files', i, 'name'],
            message: 'Choose a .' + expected + ' file.',
          });
      });
    });
  const {
    handleSubmit,
    setValue,
    unregister,
    watch,
    formState: { isSubmitted, errors },
  } = useForm<{ files: FileChoice[] }>({
    resolver: zodResolver(schema),
    defaultValues: { files: [] },
  });
  const files = watch('files') ?? [];
  function run({ files }: { files: FileChoice[] }) {
    const ids = files.map((x) => x.id);
    task.run(
      { kind: 'execute', id: card.id, definitionHash: card.definitionHash, files: ids },
      (reply) => setResult(reply.execution),
    );
  }
  const previous = result ? t('Run setup') : t('Workflows');
  function goBack() {
    task.reset();
    if (result) {
      setResult(undefined);
    } else back();
  }

  return (
    <form
      className="desktop-report"
      noValidate
      onSubmit={(event) => {
        if (!result) void handleSubmit(run)(event);
        else event.preventDefault();
      }}
    >
      <div className="app-main" key={result?.id ?? 'setup'}>
        <Button tone="quiet" disabled={task.pending} onClick={goBack}>
          ← {previous}
        </Button>
        <div className="app-heading">
          <h2>{result ? t('Files ready') : card.name}</h2>
          {supported && !result && card.version > 1 && (
            <Button disabled={task.pending} onClick={() => ask(true)}>
              {t('Restore previous version')}
            </Button>
          )}
        </div>
        {confirm && (
          <AppDialog label={title} onClose={() => ask(false)}>
            <div className="trial-layout">
              <h2 id={title}>{t('Restore previous version')}</h2>
              <p>
                {t(
                  'Restore this workflow’s previous rules? The name and appearance will stay the same.',
                )}
              </p>
              <div className="form-actions">
                <Button onClick={() => ask(false)}>{t('Cancel')}</Button>
                <Button
                  tone="primary"
                  onClick={() => {
                    ask(false);
                    task.run({ kind: 'rollback', id: card.id, version: card.version }, restored);
                  }}
                >
                  {t('Restore previous version')}
                </Button>
              </div>
            </div>
          </AppDialog>
        )}
        {!result ? (
          <>
            <section>
              <strong>{t('Workflow checks')}</strong>
              <p>{card.conditions}</p>
            </section>
            <section>
              <h3>{t('Input files')}</h3>
              {uniqueTypes ? (
                <div className="desktop-buttons">
                  <Button disabled={task.pending} onClick={() => suggest(false)}>
                    {t('Use saved folder')}
                  </Button>
                  <Button disabled={task.pending} onClick={() => suggest(true)}>
                    {t('Choose folder')}
                  </Button>
                  {folder && <span>{folder}</span>}
                </div>
              ) : (
                <p className="hint">
                  {t('Some inputs share a file type. Choose each file to confirm its role.')}
                </p>
              )}
              {slots.map(({ name, label }, i) => {
                const file = files[i];
                return (
                  <div className="desktop-field" key={i}>
                    <strong>{label}</strong>
                    <div className="desktop-buttons">
                      <Button
                        disabled={task.pending}
                        aria-label={label}
                        aria-invalid={isSubmitted && (!file || !!errors.files?.[i])}
                        onClick={() =>
                          task.run({ kind: 'pick', multiple: false }, (r) => {
                            const file = r.picked?.[0];
                            if (file) setValue(`files.${i}`, file, { shouldValidate: true });
                          })
                        }
                      >
                        <FileTypeIcon filename={file?.name ?? name} />
                        {file?.name ?? t('Choose file')}
                      </Button>
                      {file && (
                        <Button
                          disabled={task.pending}
                          aria-label={t('Remove') + ' ' + file.name}
                          onClick={() => {
                            task.reset();
                            unregister(`files.${i}`);
                          }}
                        >
                          <X size={15} />
                        </Button>
                      )}
                    </div>
                    {errors.files?.[i]?.name?.message && (
                      <span role="alert">{message(errors.files[i].name.message)}</span>
                    )}
                    {isSubmitted && !file && <span role="alert">{t('Choose a file.')}</span>}
                  </div>
                );
              })}
            </section>
          </>
        ) : (
          <Results result={result} task={task} />
        )}
      </div>
      <div className="report-actions">
        <Feedback task={task} />
        {supported && task.failedRun && (
          <Button onClick={() => onFix(task.failedRun!, files)}>{t('Fix with AI')}</Button>
        )}
        <Button disabled={task.pending} onClick={goBack}>
          {t('Back')}
        </Button>
        {!result && task.kind !== 'execute' && (
          <Button type="submit" tone="primary" disabled={task.pending}>
            {t('Run workflow')}
          </Button>
        )}
      </div>
    </form>
  );
}
