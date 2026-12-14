import type { ReactNode } from 'react';
import { ArrowDownToLine, ArrowLeft, Check } from 'lucide-react';
import { Button } from '../../shared/ui';
import { useLanguage } from '../../shared/language';
import { FileTypeIcon } from './FileTypeIcon';
export function RunResults({
  name,
  outputs,
  busy,
  onSave,
  onSaveAll,
  onReturn,
  back,
  feedback,
}: {
  name: string;
  outputs: string[];
  busy: boolean;
  onSave: (index: number) => void;
  onSaveAll?: () => void;
  onReturn: () => void;
  back: () => void;
  feedback: ReactNode;
}) {
  const { t, locale } = useLanguage();
  const hr = locale === 'hr';
  const report = !onSaveAll;
  const outputLabel = hr ? 'Izlazne datoteke' : 'Output files';
  return (
    <div
      className="app-main app-main-result"
      role="region"
      aria-label={hr ? 'Rezultati postupka' : 'Workflow results'}
      tabIndex={0}
    >
      <Button className="back" tone="quiet" disabled={busy} onClick={onReturn}>
        <ArrowLeft size={16} /> {t('Run setup')}
      </Button>
      <div className="app-heading">
        <div>
          <h2>{report ? t('Report result') : name}</h2>
          <p>
            {report
              ? t('Open the saved document in Word and review it before use.')
              : hr
                ? 'Spremite izrađene datoteke i pregledajte ih u odgovarajućim programima.'
                : 'Save the generated files to review them in your document tools.'}
          </p>
        </div>
      </div>
      <section className="result-panel">
        <div className="result-tools">
          <span className="tag">
            <Check size={14} />
            {t('Files ready')}
          </span>
          {report && <strong>{name}</strong>}
          {outputs.length > 1 && onSaveAll && (
            <Button tone="primary" disabled={busy} onClick={onSaveAll}>
              <ArrowDownToLine size={16} />
              {t('Save all')}
            </Button>
          )}
        </div>
        {outputs.length > 3 && (
          <h3 className="output-count">
            {outputLabel} · {outputs.length}
          </h3>
        )}
        <ul className="file-list" aria-label={outputLabel}>
          {outputs.map((filename, index) => (
            <li className="file-result" key={filename}>
              <FileTypeIcon filename={filename} large />
              <div>
                <h3>{filename}</h3>
                <p>{report ? t('Word file') : filename.split('.').at(-1)?.toUpperCase()}</p>
              </div>
              <Button
                aria-label={report ? t('Save') : t('Save') + ' ' + filename}
                disabled={busy}
                onClick={() => onSave(index)}
              >
                <ArrowDownToLine size={16} />
                {t('Save')}
              </Button>
            </li>
          ))}
        </ul>
      </section>
      <div className="form-actions run-feedback">
        {feedback}
        <Button disabled={busy} onClick={back}>
          {t('Back to workflows')}
        </Button>
      </div>
    </div>
  );
}
