import { WorkflowRules } from '../features/workflows/WorkflowRules';
import { useLanguage } from '../shared/language';
import { AppDialog } from '../features/workflows/AppDialog';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { SetupStep, InputMode } from '../features/workflows/RunFields';
import { Button } from '../shared/ui';
import { GuidedRun, RunFile, FolderActions } from './GuidedRun';
import { RunResults } from '../features/workflows/RunResults';
import { Feedback } from './Results';
import { type SavedCard, type Execution } from './workflow';
import type { Task } from './useOperation';
import type { FileChoice } from './contract';

const selected = z.object({ name: z.string(), id: z.uuid(), modified: z.number() });
export function RunCustom({
  card,
  folders,
  mode,
  onMode,
  task,
  back,
  restored,
  supported,
  onFix,
}: {
  mode: InputMode;
  onMode: (mode: InputMode) => void;
  supported: boolean;
  onFix: (failed: string, files: FileChoice[]) => void;
  card: SavedCard;
  folders: string[];
  task: Task;
  back: () => void;
  restored: () => void;
}) {
  const { t, message, locale } = useLanguage();
  const [step, setStep] = useState<SetupStep>(1);
  const [confirm, ask] = useState(false);
  const title = useId();
  const [result, setResult] = useState<Execution>();

  const uniqueTypes =
    new Set(card.inputs.map((input) => input.name.split('.').at(-1)?.toLowerCase())).size ===
    card.inputs.length;
  function suggest(choose: boolean, slot?: number) {
    task.run(
      { kind: 'suggest', id: card.id, definitionHash: card.definitionHash, choose, slot },
      (r) => {
        if (r.picked && slot !== undefined && r.picked[0])
          setValue(`files.${slot}`, r.picked[0], { shouldValidate: true });
        else if (r.picked) {
          setValue('files', r.picked, { shouldValidate: true });
        }
      },
      () => (slot === undefined ? setValue('files', []) : unregister(`files.${slot}`)),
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
    clearErrors,
    watch,
    formState: { isSubmitted, errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { files: [] },
  });
  const files = watch('files') ?? [];
  function run({ files }: z.infer<typeof schema>) {
    if (step === 1) {
      setStep(2);
      return;
    }
    const ids = files.map((x) => x.id);
    task.run(
      { kind: 'execute', id: card.id, definitionHash: card.definitionHash, files: ids },
      (reply) => setResult(reply.execution),
    );
  }
  if (result)
    return (
      <RunResults
        name={card.name}
        outputs={result.outputs}
        busy={task.pending}
        back={back}
        onReturn={() => {
          task.reset();
          setResult(undefined);
        }}
        onSave={(index) => task.run({ kind: 'download', id: result.id, index, archive: false })}
        onSaveAll={() => task.run({ kind: 'download', id: result.id })}
        feedback={<Feedback task={task} />}
      />
    );
  function change(next: InputMode) {
    if (mode === next) return;
    task.reset();
    setValue('files', []);
    clearErrors('files');
    onMode(next);
  }
  const fields = slots.map((slot, i) => ({
    ...slot,
    file: files[i],
    invalid: isSubmitted && (!files[i] || !!errors.files?.[i]),
  }));
  const failed = task.failedRun;
  return (
    <GuidedRun
      name={card.name}
      hint={
        locale === 'hr'
          ? 'Prije pokretanja provjerite ulazne datoteke i pravila postupka.'
          : 'Confirm the source files and workflow checks before you run.'
      }
      step={step}
      running={task.kind === 'execute'}
      busy={task.pending}
      back={back}
      slots={fields}
      method={{ mode, onChange: change }}
      onSubmit={() => void handleSubmit(run, () => setStep(1))()}
      onReturn={() => {
        task.reset();
        setStep(1);
      }}
      details={<WorkflowRules summary={card.ruleSummary} conditions={card.conditions} />}
      feedback={
        <>
          <Feedback task={task} />
          {supported && failed && (
            <Button onClick={() => onFix(failed, files)}>{t('Fix with AI')}</Button>
          )}
        </>
      }
      extra={
        <>
          {supported && card.version > 1 && (
            <Button disabled={task.pending} onClick={() => ask(true)}>
              {t('Restore previous version')}
            </Button>
          )}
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
        </>
      }
    >
      {mode === 'folder' && (
        <FolderActions
          folders={folders}
          shared={uniqueTypes}
          find={() => suggest(false)}
          choose={() => suggest(true)}
        />
      )}
      <div className="file-list">
        {fields.map(({ name, label, file, invalid }, i) => (
          <RunFile
            key={label}
            folder={
              mode === 'folder'
                ? { name: folders[i] ?? '', choose: () => suggest(true, i) }
                : undefined
            }
            label={label}
            file={file}
            expected={name}
            error={
              invalid
                ? (message(errors.files?.[i]?.name?.message) ?? t('Choose a file.'))
                : undefined
            }
            pick={() =>
              task.run({ kind: 'pick', multiple: false }, (reply) => {
                const picked = reply.picked?.[0];
                if (picked) setValue(`files.${i}`, picked, { shouldValidate: true });
              })
            }
            remove={() => {
              task.reset();
              unregister(`files.${i}`);
            }}
          />
        ))}
      </div>
    </GuidedRun>
  );
}
