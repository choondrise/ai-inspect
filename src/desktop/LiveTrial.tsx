import { TrialComparison } from './TrialComparison';
import { availableRules, selectedRules, type Rule } from './comparison';
import { comparisonDetail } from './comparisonText';
import { useLanguage } from '../shared/language';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '../shared/ui';
import { Trial } from '../features/workflows/Authoring';
import { TrialSetup, type TrialConfiguration } from '../features/workflows/TrialSetup';
import { TrialHeader, TrialLoading } from '../features/workflows/AuthoringLayout';
import { AppDialog } from '../features/workflows/AppDialog';
import { publishForm, type SavedCard, type Execution } from './workflow';
import type { Task } from './useOperation';
import { Feedback } from './Results';

function PublishName({
  onClose,
  save,
  repair,
}: {
  repair?: string | undefined;
  onClose: () => void;
  save: (name: string) => void;
}) {
  const { t } = useLanguage();
  const id = useId();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(publishForm.pick({ name: true })),
    defaultValues: { name: repair ?? '' },
  });
  return (
    <AppDialog label={id} onClose={onClose}>
      <form
        className="trial-layout"
        onSubmit={(event) => void handleSubmit(({ name }) => save(name))(event)}
      >
        <h2 id={id}>{repair ? t('Publish repaired version') : t('Publish workflow')}</h2>
        <label className="stacked-label">
          {t('Workflow name')}
          <input
            readOnly={!!repair}
            autoComplete="off"
            maxLength={80}
            aria-invalid={!!errors.name}
            {...register('name')}
          />
        </label>
        {errors.name && <p role="alert">{t('Enter a workflow name.')}</p>}
        <div className="form-actions">
          <Button onClick={onClose}>{t('Cancel')}</Button>
          <Button tone="primary" type="submit">
            {t('Publish workflow')}
          </Button>
        </div>
      </form>
    </AppDialog>
  );
}
export function LiveTrial({
  comparisonSupported,
  repair,
  task,
  card,
  source,
  back,
  published,
  catalog,
}: {
  comparisonSupported: boolean;
  repair?: import('./contract').Repair | undefined;
  task: Task;
  card: SavedCard | undefined;
  source: Execution;
  back: () => void;
  published: () => void;
  catalog: () => void;
}) {
  const lang = useLanguage();
  const { t } = lang;
  const [chosen, select] = useState<Rule[]>();
  const eligible = comparisonSupported && !repair && card ? card.outputs : [];
  const available = availableRules(eligible);
  const proposal = selectedRules(eligible, card?.comparison);
  const rules = selectedRules(eligible, chosen ?? proposal);
  const [configuration, configure] = useState<TrialConfiguration | undefined>(() =>
    repair ? { testFiles: repair.files, referenceFiles: [], references: [] } : undefined,
  );
  const [result, show] = useState<Execution>();
  const [decision, decide] = useState<boolean>();
  const [complete, setComplete] = useState(false);
  const review = result?.review;
  const preparing = !card;
  const running = task.kind === 'trial';
  function reset() {
    task.reset();
    show(undefined);
  }
  function download(output: Execution) {
    task.run({ kind: 'download', id: output.id, index: 0, archive: output.outputs.length > 1 });
  }
  function run(values: TrialConfiguration) {
    if (!card || task.pending) return;
    const references = card.outputs.map((output) =>
      values.references.find((r) => r.output === output)!,
    );
    configure({ ...values, references });
    task.run(
      {
        kind: 'trial',
        ...(rules.length ? { comparison: rules } : {}),
        id: card.id,
        files: values.testFiles.map((f) => String(f.id)),
        references: references.map((r) => (r.fileId === undefined ? null : String(r.fileId))),
      },
      (reply) => show(reply.execution),
    );
  }
  const checks = card
    ? [
        { label: t('Workflow checks'), detail: card.conditions, critical: true, passed: true },
        ...card.outputs.map((output, i) => ({
          label: output,
          critical: true,
          passed: review?.pairs[i]?.match ?? false,
          detail: comparisonDetail(review?.pairs[i], lang),
        })),
      ]
    : [];
  return (
    <main
      className="app-main app-main-trial"
      key={
        complete
          ? 'published'
          : preparing
            ? 'prepare'
            : running
              ? 'running'
              : (result?.id ?? 'setup')
      }
    >
      <TrialHeader
        busy={task.pending}
        onBack={complete ? catalog : review ? reset : back}
        stage={
          complete
            ? 'published'
            : preparing
              ? 'preparing'
              : running
                ? 'generating'
                : review
                  ? 'review'
                  : 'setup'
        }
      />
      {preparing || running ? (
        <TrialLoading
          stage={preparing ? 'preparing' : 'generating'}
          onStop={() => void window.inspect.stop({})}
        />
      ) : (
        <>
          {task.kind !== 'pick' && <Feedback task={task} />}
          <div className="trial-content" inert={task.pending}>
            {result && review && configuration ? (
              <Trial
                configuration={configuration}
                checks={checks}
                published={complete}
                onPublish={decide}
                onReturn={complete ? catalog : reset}
                onDownload={() => download(result)}
                saving={task.pending}
                onRefine={back}
                blockOverride={!!repair}
                reviewHint={
                  repair
                    ? t('Repairs require exact matches. Even timestamps can change file bytes.')
                    : review.pairs.some((pair) => pair.comparison?.length)
                      ? t(
                          'Review all files before publishing. Only the listed checks determine each content match.',
                        )
                      : t(
                          'Exact file comparison includes formatting and timestamps. Review the files before publishing.',
                        )
                }
              />
            ) : (
              <TrialSetup
                comparisonControls={
                  available.length ? (
                    <TrialComparison
                      available={available}
                      value={rules}
                      proposal={proposal}
                      change={select}
                    />
                  ) : null
                }
                fixedHint={
                  repair
                    ? t('The previous trial passed again. Retest the failed files below.')
                    : undefined
                }
                initial={configuration}
                onChange={configure}
                checks={[
                  { ...checks[0]!, label: card.conditions },
                  {
                    label: rules.length
                      ? t('Selected checks must pass for each output')
                      : t('Exact file match for each expected output'),
                    detail: '',
                    critical: true,
                    passed: false,
                  },
                ]}
                roles={card.inputs}
                examples={source.outputs}
                pick={(add) =>
                  task.run({ kind: 'pick', multiple: true }, (r) => add(r.picked ?? []))
                }
                outputNames={card.outputs}
                onSaveExamples={() => download(source)}
                saving={task.pending}
                onRefine={back}
                onReturn={back}
                onRun={run}
              />
            )}
          </div>
          {result && decision !== undefined && (
            <PublishName
              repair={repair?.card.name}
              onClose={() => decide(undefined)}
              save={(name) => {
                task.run(
                  {
                    kind: 'publish',
                    id: result.id,
                    name,
                    override: decision
                      ? 'Reviewer selected Publish anyway for the displayed reference mismatch.'
                      : '',
                  },
                  () => {
                    task.reset();
                    setComplete(true);
                    published();
                  },
                );
                decide(undefined);
              }}
            />
          )}
        </>
      )}
    </main>
  );
}
