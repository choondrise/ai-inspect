import { ArrowRight, CalendarDays, Files } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import { useLanguage } from '../../shared/language';
import { Button, Segmented } from '../../shared/ui';

export type InputMode = 'files' | 'folder';
export type SetupStep = 1 | 2;
type Method = { mode: InputMode; onChange: (mode: InputMode) => void };

// Both renderers supply their own file pickers. A missing step keeps the single-screen design.
export function RunFields({
  step,
  count,
  method,
  invalid,
  fieldsRef,
  children,
  details,
  summary,
  busy,
}: {
  step: SetupStep | undefined;
  count: number;
  method: Method | undefined;
  invalid: boolean;
  fieldsRef?: Ref<HTMLDivElement>;
  children: ReactNode;
  details: ReactNode;
  summary: ReactNode;
  busy?: boolean;
}) {
  const { t, locale, countLabel } = useLanguage();
  const hr = locale === 'hr';
  return (
    <div
      className="setup-fields"
      ref={fieldsRef}
      role="region"
      aria-label={hr ? 'Postavke postupka' : 'Workflow setup fields'}
      tabIndex={0}
      inert={busy}
    >
      {invalid && (
        <div className="notice" role="alert">
          {hr
            ? 'Prije pokretanja provjerite označena polja.'
            : 'Review the highlighted fields before running.'}
        </div>
      )}
      {step && (
        <ol className="step-list">
          <li aria-current={step === 1 ? 'step' : undefined}>
            1. {hr ? 'Odabir datoteka' : 'Select files'}
          </li>
          <li aria-current={step === 2 ? 'step' : undefined}>
            2. {hr ? 'Potvrda pokretanja' : 'Confirm run'}
          </li>
        </ol>
      )}
      <section className="form-section" hidden={step === 2}>
        <div className="section-title">
          <Files size={18} />
          <h3>{t('Input files')}</h3>
          {count > 3 && <span className="tag">{countLabel(count, 'file')}</span>}
        </div>
        {method && (
          <Segmented
            label={t('Input method')}
            options={[
              { value: 'files', label: t('Choose files') },
              { value: 'folder', label: t('Use saved folder') },
            ]}
            value={method.mode}
            onChange={method.onChange}
          />
        )}
        {children}
      </section>
      <section className="form-section" hidden={step === 1}>
        <div className="section-title">
          <CalendarDays size={18} />
          <h3>{t('Run details')}</h3>
        </div>
        {step && summary}
        {details}
      </section>
    </div>
  );
}

export function RunActions({
  step,
  onReturn,
  busy,
  children,
}: {
  step: SetupStep | undefined;
  onReturn: () => void;
  busy?: boolean;
  children?: ReactNode;
}) {
  const { t, locale } = useLanguage();
  const hr = locale === 'hr';
  return (
    <div className="form-actions setup-actions">
      {children}
      {step === 2 && (
        <Button disabled={busy} onClick={onReturn}>
          {hr ? 'Natrag na ulazne datoteke' : 'Back to input files'}
        </Button>
      )}
      <Button type="submit" disabled={busy} tone="primary">
        {step === 1
          ? hr
            ? 'Provjeri podatke o pokretanju'
            : 'Review run details'
          : t('Run workflow')}{' '}
        <ArrowRight size={16} />
      </Button>
    </div>
  );
}
