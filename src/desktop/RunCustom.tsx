import { AuthoringProgress } from '../features/workflows/AuthoringProgress';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { X, Download } from 'lucide-react';
import { Button } from '../shared/ui';
import { FileTypeIcon } from '../features/workflows/FileTypeIcon';
import { Feedback, Results } from './Results';
import { publishForm, type SavedCard, type Execution } from './workflow';
import type { Task } from './useOperation';
import type { FileChoice } from './contract';

const selected = z.object({ name: z.string(), id: z.uuid(), modified: z.number() });
export function RunCustom({
  card,
  task,
  trial = false,
  back,
  published,
}: {
  card: SavedCard;
  task: Task;
  trial?: boolean;
  back: () => void;
  published: () => void;
}) {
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
    ...(trial ? card.outputs.map((name) => ({ name, label: 'Expected output for ' + name })) : []),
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
      trial
        ? {
            kind: 'trial',
            id: card.id,
            files: ids.slice(0, card.inputs.length),
            references: ids.slice(card.inputs.length),
          }
        : { kind: 'execute', id: card.id, definitionHash: card.definitionHash, files: ids },
      (reply) => setResult(reply.execution),
    );
  }
  const mismatch = result?.review?.pairs.some((p) => !p.match);
  const publish = useForm<z.infer<typeof publishForm>>({
    resolver: zodResolver(
      mismatch ? publishForm.extend({ override: z.string().trim().min(1).max(1000) }) : publishForm,
    ),
    defaultValues: { name: '', override: '' },
  });
  const previous = result
    ? trial
      ? 'Trial setup'
      : 'Run setup'
    : trial
      ? 'Authoring'
      : 'Workflows';
  function goBack() {
    task.reset();
    if (result) {
      setResult(undefined);
      publish.reset();
    } else back();
  }
  const review = result?.review;
  return (
    <form
      className="desktop-report"
      noValidate
      onSubmit={(event) => {
        if (!result) void handleSubmit(run)(event);
        else if (review)
          void publish.handleSubmit((values) =>
            task.run({ kind: 'publish', id: result.id, ...values }, published),
          )(event);
        else event.preventDefault();
      }}
    >
      <div className="app-main" key={result?.id ?? 'setup'}>
        <Button tone="quiet" disabled={task.pending} onClick={goBack}>
          ← {previous}
        </Button>
        <div className="app-heading">
          <h2>{review ? 'Review trial' : result ? 'Files ready' : card.name}</h2>
        </div>
        {trial && <AuthoringProgress current={review ? 'Review trial' : 'Trial setup'} />}
        {!result ? (
          <>
            <section>
              <strong>Workflow checks</strong>
              <p>{card.conditions}</p>
            </section>
            <section>
              <h3>{trial ? 'Test inputs and expected outputs' : 'Input files'}</h3>
              {!trial &&
                (uniqueTypes ? (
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
                ))}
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
          <>
            {!review && <Results result={result} task={task} />}
            {review && (
              <section>
                <h3>Test inputs</h3>
                <div className="desktop-buttons">
                  {files.slice(0, card.inputs.length).map((file, i) => (
                    <span className="file-chip" key={i}>
                      <FileTypeIcon filename={file.name} />
                      {file.name}
                    </span>
                  ))}
                </div>
                <h3>Automatic checks passed</h3>
                <div className="desktop-buttons">
                  <strong>
                    {review.pairs.filter((p) => p.match).length} of {review.pairs.length} files
                    match exactly
                  </strong>
                  {review.pairs.length > 1 && (
                    <Button
                      disabled={task.pending}
                      onClick={() => task.run({ kind: 'download', id: result.id })}
                    >
                      Save all
                    </Button>
                  )}
                </div>
                <p>
                  File comparison uses exact bytes. Formatting and document timestamps can cause
                  differences.
                </p>
                {review.pairs.map((pair, i) => (
                  <div className="desktop-buttons" key={pair.output}>
                    <span className="file-chip">
                      <FileTypeIcon filename={pair.output} />
                      {pair.output}
                    </span>{' '}
                    →{' '}
                    <span className="file-chip">
                      <FileTypeIcon filename={pair.reference} />
                      {files[card.inputs.length + i]?.name}
                    </span>
                    <strong className={pair.match ? '' : 'field-error'}>
                      {pair.match ? 'Exact match' : 'Different'}
                    </strong>
                    <Button
                      disabled={task.pending}
                      aria-label={'Download ' + pair.output}
                      title={'Download ' + pair.output}
                      onClick={() =>
                        task.run({
                          kind: 'download',
                          id: result.id,
                          index: result.outputs.indexOf(pair.output),
                        })
                      }
                    >
                      <Download size={15} />
                    </Button>
                  </div>
                ))}
                <label className="desktop-field">
                  Workflow name
                  <input
                    {...publish.register('name')}
                    aria-invalid={!!publish.formState.errors.name}
                  />
                </label>
                {mismatch && (
                  <label className="desktop-field">
                    Explain why you accept the differences before publishing
                    <input
                      {...publish.register('override')}
                      aria-invalid={!!publish.formState.errors.override}
                    />
                  </label>
                )}
              </section>
            )}
          </>
        )}
      </div>
      <div className="report-actions">
        <Feedback task={task} />
        <Button disabled={task.pending} onClick={goBack}>
          Back
        </Button>
        {(!result || review) && (
          <Button type="submit" tone="primary" disabled={task.pending}>
            {review ? 'Publish workflow' : trial ? 'Run trial' : 'Run workflow'}
          </Button>
        )}
      </div>
    </form>
  );
}
