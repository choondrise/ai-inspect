import { exampleMatches } from './exampleMatches';
import { useLanguage } from '../../shared/language';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowDownToLine, FlaskConical, Paperclip, X } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { CaseSelector } from './CaseSelector';
import {
  compatible as matches,
  blankCase,
  caseSchema,
  joinCases,
  trialCases,
  type TrialCase,
  type TrialConfiguration,
  type TrialFile,
  type Roles,
} from './trialCases';
export type { TrialConfiguration } from './trialCases';

import { Button } from '../../shared/ui';
import { documentExtensions, FileTypeIcon, isSupportedFilename } from './FileTypeIcon';
import { WorkflowRules, type RuleSummary } from './WorkflowRules';

function TrialFileList({
  files,
  label,
  locked,
  onRemove,
}: {
  files: TrialFile[];
  label: string;
  locked?: boolean;
  onRemove: (id: TrialFile['id']) => void;
}) {
  const { t } = useLanguage();
  if (!files.length) return null;
  return (
    <ul className="attachments" aria-label={label}>
      {files.map((file) => (
        <li key={file.id}>
          <FileTypeIcon filename={file.name} />
          <span>{file.name}</span>
          {!locked && (
            <button
              type="button"
              aria-label={`${t('Remove')} ${file.name}`}
              onClick={() => onRemove(file.id)}
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

type SetupProps = {
  comparisonControls?: ReactNode;
  summary?: RuleSummary | undefined;
  conditions?: string | undefined;
  pick?: (add: (files: TrialFile[]) => void) => void;
  roles?: Roles;
  examples?: readonly string[];

  onChange: (configuration: TrialConfiguration) => void;
  fixedHint?: string | undefined;
  initial?: TrialConfiguration | undefined;
  outputNames: readonly string[];
  onSaveExamples: () => void;
  saving: boolean;
  onRefine: () => void;
  onRun: (configuration: TrialConfiguration) => void;
  onReturn: () => void;
  multiple?: boolean;
  initialCase?: number | undefined;
};

export function TrialSetup(props: SetupProps) {
  const { t } = useLanguage();
  const wrapper = useRef<HTMLFormElement>(null);
  const [selected, select] = useState(props.initialCase ?? 0);
  const [submitted, setSubmitted] = useState(false);
  const [revision, reset] = useState(0);
  const cases = trialCases(props.initial ?? blankCase());
  const current = Math.min(selected, cases.length - 1);
  const schema = caseSchema(props.outputNames, props.roles);
  const states = cases.map((item) => schema.safeParse(item).success);
  const replace = (value: TrialCase) =>
    cases.map((item, index) => (index === current ? value : item));
  function run(value: TrialCase) {
    const inputs = replace(value);
    const invalid = inputs.findIndex((item) => !schema.safeParse(item).success);
    if (invalid >= 0) {
      setSubmitted(true);
      select(invalid);
      window.requestAnimationFrame(() =>
        wrapper.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    props.onRun(joinCases(inputs));
  }
  return (
    <>
      {props.multiple && (
        <CaseSelector
          current={current}
          select={select}
          states={states}
          edit={{
            submitted,
            add: () => {
              if (cases.length >= 10) return;
              props.onChange(joinCases([...cases, blankCase()]));
              select(cases.length);
            },
            remove: () => {
              if (cases.length < 2) return;
              props.onChange(joinCases(cases.filter((_, index) => index !== current)));
              select(Math.max(0, current - 1));
              reset(revision + 1);
            },
          }}
        />
      )}
      {submitted && states.some((ready, i) => !ready && i !== current) && (
        <p className="field-error" role="status">
          {t('Check the highlighted case before running the trial.')}
        </p>
      )}
      <CaseForm
        wrapper={wrapper}
        {...props}
        key={revision + '-' + current}
        initial={cases[current]}
        showErrors={submitted}
        onAttempt={() => setSubmitted(true)}
        count={cases.length}
        onChange={(value) => props.onChange(joinCases(replace(value)))}
        onRun={run}
      />
    </>
  );
}

function CaseForm({
  wrapper,
  count,
  showErrors,
  onAttempt,
  comparisonControls,
  fixedHint,
  initial,
  pick,
  roles,
  examples,
  onChange,
  summary,
  conditions,
  outputNames,
  onSaveExamples,
  saving,
  onRefine,
  onRun,
  onReturn,
}: SetupProps & {
  wrapper: React.RefObject<HTMLFormElement | null>;
  count: number;
  showErrors: boolean;
  onAttempt: () => void;
}) {
  const { t, message, locale } = useLanguage();
  const [unmatchedOnly, setUnmatchedOnly] = useState(false);
  const identity = useId();
  const testInput = useRef<HTMLInputElement>(null);
  const expectedInput = useRef<HTMLInputElement>(null);
  const nextId = useRef(
    Math.max(
      0,
      ...[...(initial?.testFiles ?? []), ...(initial?.referenceFiles ?? [])].map((file) =>
        typeof file.id === 'number' ? file.id : 0,
      ),
    ),
  );
  const compatible = (name: string, output: string) => matches(roles, name, output);
  const mapped = exampleMatches(outputNames, examples ?? outputNames);
  const available = (output: string) => mapped.has(output);
  const {
    control,
    getValues,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitted },
  } = useForm<TrialCase>({
    resolver: zodResolver(caseSchema(outputNames, roles)),
    defaultValues: initial ?? blankCase(),
    ...(showErrors && { mode: 'onChange' as const }),
  });
  const testFiles = useWatch({ control, name: 'testFiles' });
  const referenceFiles = useWatch({ control, name: 'referenceFiles' });
  const references = useWatch({ control, name: 'references' });
  const fields = caseSchema(outputNames, roles).shape;
  const inputError =
    errors.testFiles?.message ??
    (showErrors ? fields.testFiles.safeParse(testFiles).error?.issues[0]?.message : undefined);
  const referenceError =
    errors.references?.message ??
    (showErrors ? fields.references.safeParse(references).error?.issues[0]?.message : undefined);
  const referencesByOutput = new Map(references.map((reference) => [reference.output, reference]));
  const assignedFiles = new Map(
    references.flatMap((reference) =>
      reference.fileId === undefined ? [] : [[reference.fileId, reference.output]],
    ),
  );

  function addFiles(field: 'testFiles' | 'referenceFiles', selected: FileList | null) {
    const added = Array.from(selected ?? [], (file) => file.name)
      .filter(isSupportedFilename)
      .map((name) => ({ id: ++nextId.current, name }));
    append(field, added);
  }
  function append(field: 'testFiles' | 'referenceFiles', added: TrialFile[]) {
    if (!added.length) return;
    const files = [...getValues(field), ...added];
    setValue(field, files, { shouldValidate: isSubmitted });
    if (field !== 'referenceFiles') return onChange(getValues());

    const matches = [...getValues('references')];
    const used = new Set(matches.map((reference) => reference.fileId));
    for (const output of outputNames) {
      if (matches.some((reference) => reference.output === output)) continue;
      const candidates = files.filter((file) => !used.has(file.id) && file.name === output);
      const file =
        candidates.length === 1
          ? candidates[0]
          : outputNames.length === 1 && files.length === 1 && compatible(files[0]!.name, output)
            ? files[0]
            : undefined;
      if (file) {
        matches.push({ output, name: file.name, fileId: file.id });
        used.add(file.id);
      }
    }
    setValue('references', matches, { shouldValidate: isSubmitted });
    onChange(getValues());
  }

  function removeFile(field: 'testFiles' | 'referenceFiles', id: TrialFile['id']) {
    setValue(
      field,
      getValues(field).filter((file) => file.id !== id),
      { shouldValidate: isSubmitted },
    );
    if (field === 'referenceFiles') {
      setValue(
        'references',
        getValues('references').filter((reference) => reference.fileId !== id),
        { shouldValidate: isSubmitted },
      );
    }
    onChange(getValues());
  }

  function chooseReference(output: string, value: string) {
    const remaining = getValues('references').filter((reference) => reference.output !== output);
    if (value === 'assistant') remaining.push({ output, name: mapped.get(output)! });
    const file = getValues('referenceFiles').find((candidate) => String(candidate.id) === value);
    if (file) remaining.push({ output, name: file.name, fileId: file.id });
    setValue('references', remaining, { shouldValidate: isSubmitted });
    onChange(getValues());
  }

  return (
    <form
      ref={wrapper}
      className="trial-layout"
      aria-label={t('Trial setup')}
      onSubmit={(event) => {
        void handleSubmit(onRun, () => {
          onAttempt();
          const form = event.target;
          if (form instanceof HTMLFormElement) {
            window.requestAnimationFrame(() =>
              form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
            );
          }
        })(event);
      }}
    >
      {(inputError || referenceError) && (
        <p className="notice" role="alert">
          {t('Choose the missing trial files before running the comparison.')}
        </p>
      )}
      <section className="form-section">
        <h3>{t('Test inputs')}</h3>
        <p className="hint">{fixedHint ?? t('Add files in as many batches as you need.')}</p>
        {roles && (
          <p className="hint">
            {t('Input order:')} {roles.map((slot) => slot.original ?? slot.name).join(' → ')}
          </p>
        )}
        {!fixedHint && (
          <div className="trial-actions">
            <Button
              aria-invalid={Boolean(inputError)}
              aria-describedby={inputError ? `${identity}-test-error` : undefined}
              onClick={() =>
                pick ? pick((files) => append('testFiles', files)) : testInput.current?.click()
              }
            >
              <Paperclip size={16} /> {t('Add test files')}
            </Button>
            <input
              ref={testInput}
              type="file"
              hidden
              aria-label={t('Trial input files')}
              accept={documentExtensions}
              multiple
              onChange={(event) => {
                addFiles('testFiles', event.target.files);
                event.target.value = '';
              }}
            />
          </div>
        )}
        <TrialFileList
          locked={!!fixedHint}
          files={testFiles}
          label={t('Selected test inputs')}
          onRemove={(id) => removeFile('testFiles', id)}
        />
        {inputError && (
          <p className="field-error" id={`${identity}-test-error`}>
            {message(inputError)}
          </p>
        )}
      </section>
      <section className="form-section">
        <h3>{t('Expected outputs')}</h3>
        <p className="hint">
          {t('Match one reference to each output. Unique matching filenames pair automatically.')}
        </p>
        <div className="trial-actions">
          <Button
            onClick={() =>
              pick
                ? pick((files) => append('referenceFiles', files))
                : expectedInput.current?.click()
            }
          >
            <Paperclip size={16} /> {t('Add expected files')}
          </Button>
          <input
            ref={expectedInput}
            type="file"
            hidden
            aria-label={t('Expected output files')}
            accept={documentExtensions}
            multiple
            onChange={(event) => {
              addFiles('referenceFiles', event.target.files);
              event.target.value = '';
            }}
          />
          <Button tone="quiet" disabled={saving} onClick={onSaveExamples}>
            <ArrowDownToLine size={16} /> {t('Save assistant examples')}
          </Button>
          <Button
            disabled={
              !outputNames.some((output) => available(output) && !referencesByOutput.has(output))
            }
            onClick={() => {
              setValue(
                'references',
                outputNames
                  .filter((output) => available(output) || referencesByOutput.has(output))
                  .map(
                    (output) =>
                      referencesByOutput.get(output) ?? { output, name: mapped.get(output)! },
                  ),
                { shouldValidate: isSubmitted },
              );
              onChange(getValues());
            }}
          >
            {t('Use examples for unmatched outputs')}
          </Button>
        </div>
        <TrialFileList
          files={referenceFiles}
          label={t('Uploaded reference files')}
          onRemove={(id) => removeFile('referenceFiles', id)}
        />
        <p className="hint" role="status">
          {references.length} {t('of')} {outputNames.length} {t('outputs matched')}
        </p>
        {outputNames.length > 3 && (
          <Button
            tone="quiet"
            aria-pressed={unmatchedOnly}
            onClick={() => setUnmatchedOnly(!unmatchedOnly)}
          >
            {unmatchedOnly ? t('Show all outputs') : t('Show unmatched only')}
          </Button>
        )}
        <ul className="trial-pairs" aria-label={t('Output and reference pairs')}>
          {outputNames.map((output, index) => {
            const reference = referencesByOutput.get(output);
            if (unmatchedOnly && reference) return null;
            const id = `${identity}-reference-${index}`;
            return (
              <li key={output}>
                <span className="file-chip">
                  <FileTypeIcon filename={output} />
                  <span>{output}</span>
                </span>
                <label className="sr-only" htmlFor={id}>
                  {t('Reference for')} {output}
                </label>
                <select
                  id={id}
                  aria-invalid={Boolean(referenceError && !reference)}
                  aria-describedby={
                    referenceError && !reference ? `${identity}-references-error` : undefined
                  }
                  value={reference ? String(reference.fileId ?? 'assistant') : ''}
                  onChange={(event) => chooseReference(output, event.target.value)}
                >
                  <option value="">{t('Choose a reference')}</option>
                  {available(output) && (
                    <option value="assistant">{t('Use assistant example')}</option>
                  )}
                  {referenceFiles.map((file) => (
                    <option
                      key={file.id}
                      value={file.id}
                      disabled={
                        !compatible(file.name, output) ||
                        (assignedFiles.has(file.id) && assignedFiles.get(file.id) !== output)
                      }
                    >
                      {file.name}
                    </option>
                  ))}
                </select>
              </li>
            );
          })}
        </ul>
        {referenceError && (
          <p className="field-error" id={`${identity}-references-error`}>
            {message(referenceError)}
          </p>
        )}
      </section>
      <section className="form-section trial-validation">
        <h3>{t('Trial validation')}</h3>
        <WorkflowRules summary={summary} conditions={conditions} refine={onRefine} />
        {comparisonControls ?? (
          <p className="hint">
            {t(
              'Comparison checks exact file bytes. Formatting and timestamps can cause differences.',
            )}
          </p>
        )}
        {!pick && (
          <p className="hint">
            {locale === 'hr'
              ? 'Usporedba je u ovom prikazu simulirana.'
              : 'This demo simulates the comparison.'}
          </p>
        )}
      </section>
      <div className="form-actions trial-footer">
        <div className="form-actions">
          <Button onClick={onReturn}>{t('Back to authoring')}</Button>
          <Button tone="primary" type="submit">
            <FlaskConical size={16} />{' '}
            {count > 1 ? t('Run all cases') : t('Generate and compare outputs')}
          </Button>
        </div>
      </div>
    </form>
  );
}
