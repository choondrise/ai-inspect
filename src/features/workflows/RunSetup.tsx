import { zodResolver } from '@hookform/resolvers/zod';
import { FolderOpen } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { useLanguage } from '../../shared/language';
import { demoName } from './demoLabels';
import { RunActions, RunFields, type InputMode, type SetupStep } from './RunFields';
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

export type InputPreference = { mode: InputMode; folder: string };

export function RunSetup({
  workflow,
  guided,
  previewStep,
  scenario,
  previousSetup,
  inputPreference,
  onInputPreferenceChange,
  onRun,
}: {
  workflow: Workflow;
  guided: boolean;
  previewStep?: SetupStep | undefined;
  scenario: Scenario;
  previousSetup: Setup | null;
  inputPreference: InputPreference;
  onInputPreferenceChange: (preference: InputPreference) => void;
  onRun: (setup: Setup) => void;
}) {
  const { mode, folder } = inputPreference;
  const { t, locale } = useLanguage();
  const hr = locale === 'hr';
  const [currentStep, setStep] = useState<SetupStep>(1);
  const step = guided ? (previewStep ?? currentStep) : undefined;
  const setupFields = useRef<HTMLDivElement>(null);
  const roles = workflow.inputRoles;
  const choosingFiles = step === 1;
  const schema = setupSchema.extend({
    date: choosingFiles ? z.string() : setupSchema.shape.date,
    folder:
      mode === 'folder'
        ? z.string().min(1, hr ? 'Odaberite spremljenu mapu.' : 'Choose a saved folder.')
        : z.string(),
    files: setupSchema.shape.files.superRefine((files, context) => {
      for (const role of roles) {
        if (!files[role]) {
          context.addIssue({
            code: 'custom',
            path: [role],
            message: hr
              ? t('Choose a file.')
              : `Choose a file for ${demoInputs[role].label.toLowerCase()}.`,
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

  function showStep(next: SetupStep) {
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
      <RunFields
        step={step}
        count={roles.length}
        method={{
          mode,
          onChange(value) {
            if (value === 'files') clearErrors('folder');
            onInputPreferenceChange({ mode: value, folder });
          },
        }}
        invalid={Object.keys(errors).length > 0}
        fieldsRef={setupFields}
        summary={
          <p className="hint">
            {roles.map((role) => demoName(getValues(`files.${role}`) ?? '', locale)).join(' · ')}
          </p>
        }
        details={
          <label className="stacked-label">
            {t('Report date')}
            <input type="date" {...register('date')} aria-invalid={Boolean(errors.date)} />
            {errors.date?.message && (
              <span className="field-error">
                {hr ? t('Choose a valid date.') : errors.date.message}
              </span>
            )}
          </label>
        }
      >
        {mode === 'folder' && (
          <label className="folder-choice">
            <FolderOpen size={19} />
            <span>{hr ? 'Spremljena mapa' : 'Saved folder'}</span>
            <select
              aria-label={hr ? 'Spremljena mapa' : 'Saved folder'}
              value={folder}
              aria-invalid={Boolean(errors.folder)}
              onChange={(event) => selectFolder(event.target.value)}
            >
              <option value="">{hr ? 'Odaberite oglednu mapu' : 'Select a sample folder'}</option>
              <option value="Weekly inspection">
                {hr ? 'Dokumenti / Tjedni pregled' : 'Documents / Weekly inspection'}
              </option>
              <option value="Project archive">
                {hr ? 'Dokumenti / Arhiva projekta' : 'Documents / Project archive'}
              </option>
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
                  {label === 'Excel workbook' || label === 'Word template'
                    ? t(label)
                    : demoName(label, locale)}
                </span>
                <select {...register(`files.${role}`)} aria-invalid={Boolean(error)}>
                  <option value="">
                    {hr ? 'Odaberite oglednu datoteku' : 'Select a sample file'}
                  </option>
                  {options.map((file) => (
                    <option key={file.name} value={file.name}>
                      {demoName(file.name, locale)} ·{' '}
                      {hr
                        ? file.modified.replace(/^(\d+) Nov (\d{4})/, '$1. 11. $2.')
                        : file.modified}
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
            {hr
              ? 'Prijedlozi su poredani po vremenu izmjene. Svaku datoteku možete zamijeniti.'
              : 'Suggestions are ordered by modification time. You can replace any file.'}
          </p>
        )}
      </RunFields>
      <RunActions step={step} onReturn={() => showStep(1)} />
    </form>
  );
}
