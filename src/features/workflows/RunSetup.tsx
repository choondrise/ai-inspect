import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, CalendarDays, Files, FolderOpen } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button, Segmented } from '../../shared/ui';
import { FileTypeIcon } from './FileTypeIcon';
import {
  emptySetup,
  demoInputs,
  exampleSetup,
  setupSchema,
  type Scenario,
  type Setup,
  type Workflow,
} from './model';

export type InputPreference = { mode: 'files' | 'folder'; folder: string };

export function RunSetup({
  workflow,
  guided,
  scenario,
  previousSetup,
  inputPreference,
  onInputPreferenceChange,
  onRun,
}: {
  workflow: Workflow;
  guided: boolean;
  scenario: Scenario;
  previousSetup: Setup | null;
  inputPreference: InputPreference;
  onInputPreferenceChange: (preference: InputPreference) => void;
  onRun: (setup: Setup) => void;
}) {
  const { mode, folder } = inputPreference;
  const [step, setStep] = useState(1);
  const setupFields = useRef<HTMLDivElement>(null);
  const roles = workflow.inputRoles;
  const choosingFiles = guided && step === 1;
  const schema = setupSchema.extend({
    date: choosingFiles ? z.string() : setupSchema.shape.date,
    folder: mode === 'folder' ? z.string().min(1, 'Choose a saved folder.') : z.string(),
    files: setupSchema.shape.files.superRefine((files, context) => {
      for (const role of roles) {
        if (!files[role]) {
          context.addIssue({
            code: 'custom',
            path: [role],
            message: `Choose a file for ${demoInputs[role].label.toLowerCase()}.`,
          });
        }
      }
    }),
  });
  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    clearErrors,
    trigger,
    formState: { errors, isSubmitted },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      ...(previousSetup ?? (scenario === 'empty' ? emptySetup : exampleSetup)),
      folder,
    },
  });

  function selectFolder(name: string) {
    onInputPreferenceChange({ mode, folder: name });
    setValue('folder', name);
    for (const role of roles) {
      setValue(`files.${role}`, name ? (demoInputs[role].options[0]?.name ?? '') : '');
    }
    if (isSubmitted) void trigger(['folder', 'files']);
  }

  function showStep(next: number) {
    setStep(next);
    if (setupFields.current) setupFields.current.scrollTop = 0;
  }

  function submit({ files, date }: Setup) {
    if (choosingFiles) showStep(2);
    else onRun({ files, date });
  }

  return (
    <form
      className="setup-form"
      noValidate
      onSubmit={(event) => {
        void handleSubmit(submit, (invalid) => {
          if (invalid.files || invalid.folder) showStep(1);
        })(event);
      }}
    >
      <div
        className="setup-fields"
        ref={setupFields}
        role="region"
        aria-label="Workflow setup fields"
        tabIndex={0}
      >
        {Object.keys(errors).length > 0 && (
          <div className="notice" role="alert">
            Review the highlighted fields before running.
          </div>
        )}
        {guided && (
          <ol className="step-list">
            <li aria-current={step === 1 ? 'step' : undefined}>1. Select files</li>
            <li aria-current={step === 2 ? 'step' : undefined}>2. Confirm run</li>
          </ol>
        )}
        <section className="form-section" hidden={guided && step !== 1}>
          <div className="section-title">
            <Files size={18} />
            <h3>Input files</h3>
            {roles.length > 3 && <span className="tag">{roles.length} files</span>}
          </div>
          <Segmented
            label="Input method"
            options={[
              { value: 'files', label: 'Choose files' },
              { value: 'folder', label: 'Use saved folder' },
            ]}
            value={mode}
            onChange={(value) => {
              if (value === 'files') clearErrors('folder');
              onInputPreferenceChange({ mode: value, folder });
            }}
          />
          {mode === 'folder' && (
            <label className="folder-choice">
              <FolderOpen size={19} />
              <span>Saved folder</span>
              <select
                aria-label="Saved folder"
                value={folder}
                aria-invalid={Boolean(errors.folder)}
                onChange={(event) => selectFolder(event.target.value)}
              >
                <option value="">Select a sample folder</option>
                <option value="Weekly inspection">Documents / Weekly inspection</option>
                <option value="Project archive">Documents / Project archive</option>
              </select>
              {errors.folder && <span className="field-error">{errors.folder.message}</span>}
            </label>
          )}
          <div className="file-list">
            {roles.map((role) => {
              const { label, options } = demoInputs[role];
              const error = errors.files?.[role];
              return (
                <label className="file-field" key={role}>
                  <span className="field-name">
                    <FileTypeIcon filename={options[0]?.name ?? ''} />
                    {label}
                  </span>
                  <select {...register(`files.${role}`)} aria-invalid={Boolean(error)}>
                    <option value="">Select a sample file</option>
                    {options.map((file) => (
                      <option key={file.name} value={file.name}>
                        {file.name} · {file.modified}
                      </option>
                    ))}
                  </select>
                  {error?.message && <span className="field-error">{error.message}</span>}
                </label>
              );
            })}
          </div>
          {mode === 'folder' && (
            <p className="hint">
              Suggestions are ordered by modification time. You can replace any file.
            </p>
          )}
        </section>
        <section className="form-section" hidden={guided && step !== 2}>
          <div className="section-title">
            <CalendarDays size={18} />
            <h3>Run details</h3>
          </div>
          {guided && (
            <p className="hint">{roles.map((role) => getValues(`files.${role}`)).join(' · ')}</p>
          )}
          <label className="stacked-label">
            Report date
            <input type="date" {...register('date')} aria-invalid={Boolean(errors.date)} />
            {errors.date?.message && <span className="field-error">{errors.date.message}</span>}
          </label>
        </section>
      </div>
      <div className="form-actions setup-actions">
        {guided && step === 2 && <Button onClick={() => showStep(1)}>Back to input files</Button>}
        <Button type="submit" tone="primary">
          {choosingFiles ? 'Review run details' : 'Run workflow'} <ArrowRight size={16} />
        </Button>
      </div>
    </form>
  );
}
