import { InputHeading, type FolderChoice } from '../features/workflows/InputHeading';
import { ArrowLeft, ChevronDown, FolderOpen, LoaderCircle, X } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { FileTypeIcon } from '../features/workflows/FileTypeIcon';
import {
  RunActions,
  RunFields,
  type InputMode,
  type SetupStep,
} from '../features/workflows/RunFields';
import { useLanguage } from '../shared/language';
import { Button } from '../shared/ui';
import type { FileChoice } from './contract';
import './guidedRun.css';

export function GuidedRun({
  name,
  hint,
  busy,
  back,
  step,
  slots,
  method,
  details,
  onSubmit,
  onReturn,
  feedback,
  children,
  extra,
  running,
}: {
  name: string;
  hint: string;
  busy: boolean;
  back: () => void;
  step: SetupStep;
  slots: { label: string; file: FileChoice | undefined; invalid: boolean }[];
  method: { mode: InputMode; onChange: (next: InputMode) => void } | undefined;
  details: ReactNode;
  onSubmit: () => void;
  onReturn: () => void;
  feedback: ReactNode;
  children: ReactNode;
  extra?: ReactNode;
  running: boolean;
}) {
  const { t, locale } = useLanguage();
  if (running)
    return (
      <div className="app-main app-main-result">
        <div className="app-heading">
          <h2>{name}</h2>
        </div>
        <section className="result-panel">
          <div className="result-state">
            <LoaderCircle className="spinner" size={27} aria-hidden="true" />
            <h3>{locale === 'hr' ? 'Obrada datoteka' : 'Processing files'}</h3>
            {feedback}
          </div>
        </section>
      </div>
    );
  return (
    <div className="app-main app-main-setup guided-run">
      <Button className="back" tone="quiet" disabled={busy} onClick={back}>
        <ArrowLeft size={16} /> {t('Back to workflows')}
      </Button>
      <div className="app-heading">
        <div>
          <h2>{name}</h2>
          <p>{hint}</p>
        </div>
        {extra}
      </div>
      <form
        className="setup-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) onSubmit();
        }}
      >
        <RunFields
          key={step}
          step={step}
          count={slots.length}
          method={method}
          invalid={step === 1 && slots.some((slot) => slot.invalid)}
          busy={busy}
          summary={
            <ul className="attachments" aria-label={t('Input files')}>
              {slots.map(
                ({ label, file }) =>
                  file && (
                    <li key={label} title={label}>
                      <FileTypeIcon filename={file.name} />
                      <span>{file.name}</span>
                    </li>
                  ),
              )}
            </ul>
          }
          details={details}
        >
          {step === 1 && children}
        </RunFields>
        <RunActions step={step} onReturn={onReturn} busy={busy}>
          {feedback}
        </RunActions>
      </form>
    </div>
  );
}

export function FolderActions({
  folders,
  shared,
  find,
  choose,
}: {
  folders: string[];
  shared: boolean;
  find: () => void;
  choose: () => void;
}) {
  const { t } = useLanguage();
  return (
    <div className="folder-choice">
      <FolderOpen size={19} />
      <Button
        disabled={
          (!shared || folders.some(Boolean)) && (!folders.length || folders.some((name) => !name))
        }
        onClick={find}
      >
        {t('Find latest files')}
      </Button>
      {shared ? (
        <Button onClick={choose}>{t('Choose folder')}</Button>
      ) : (
        <span>{t('Use separate folders for inputs of the same type.')}</span>
      )}
    </div>
  );
}

export function RunFile({
  file,
  label,
  expected,
  pick,
  error,
  remove,
  folder,
}: {
  file: FileChoice | undefined;
  label: string;
  expected: string;
  pick: () => void;
  error: string | undefined;
  remove?: () => void;
  folder?: FolderChoice | undefined;
}) {
  const { t, locale } = useLanguage();
  const id = useId();
  return (
    <div className="file-field">
      <InputHeading label={label} filename={file?.name ?? expected} folder={folder} />
      <div className="run-picker">
        <Button
          aria-label={label}
          aria-invalid={!!error}
          aria-description={file?.name}
          aria-describedby={error ? id : undefined}
          onClick={pick}
        >
          {file
            ? file.name + ' · ' + new Date(file.modified).toLocaleString(locale)
            : t('Select a file')}
          <ChevronDown size={16} />
        </Button>
        {file && remove && (
          <Button aria-label={t('Remove') + ' ' + file.name} onClick={remove}>
            <X size={15} />
          </Button>
        )}
      </div>
      {error && (
        <span role="alert" className="field-error" id={id}>
          {error}
        </span>
      )}
    </div>
  );
}
