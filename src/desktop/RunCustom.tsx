import { useState } from 'react';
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
export function RunCustom({ card, task, back }: { card: SavedCard; task: Task; back: () => void }) {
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
      label: 'Input ' + (i + 1) + ' · ' + (slot.original ?? slot.name),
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
  const previous = result ? 'Run setup' : 'Workflows';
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
          <h2>{result ? 'Files ready' : card.name}</h2>
        </div>
        {!result ? (
          <>
            <section>
              <strong>Workflow checks</strong>
              <p>{card.conditions}</p>
            </section>
            <section>
              <h3>Input files</h3>
              {uniqueTypes ? (
                <div className="desktop-buttons">
                  <Button disabled={task.pending} onClick={() => suggest(false)}>
                    Use saved folder
                  </Button>
                  <Button disabled={task.pending} onClick={() => suggest(true)}>
                    Choose folder
                  </Button>
                  {folder && <span>{folder}</span>}
                </div>
              ) : (
                <p className="hint">
                  Some inputs share a file type. Choose each file to confirm its role.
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
                        {file?.name ?? 'Choose file'}
                      </Button>
                      {file && (
                        <Button
                          disabled={task.pending}
                          aria-label={'Remove ' + file.name}
                          onClick={() => {
                            unregister(`files.${i}`);
                          }}
                        >
                          <X size={15} />
                        </Button>
                      )}
                    </div>
                    {errors.files?.[i]?.name?.message && (
                      <span role="alert">{errors.files[i].name.message}</span>
                    )}
                    {isSubmitted && !file && <span role="alert">Choose a file.</span>}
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
        <Button disabled={task.pending} onClick={goBack}>
          Back
        </Button>
        {!result && task.kind !== 'execute' && (
          <Button type="submit" tone="primary" disabled={task.pending}>
            Run workflow
          </Button>
        )}
      </div>
    </form>
  );
}
