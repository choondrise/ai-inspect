import { useId, useState } from 'react';
import { AppDialog } from '../features/workflows/AppDialog';
import { FileTypeIcon } from '../features/workflows/FileTypeIcon';
import { Button } from '../shared/ui';
import { useLanguage } from '../shared/language';

export function TrialInputs({
  files,
  close,
  prepare,
}: {
  files: string[];
  close: () => void;
  prepare: (indices: number[]) => void;
}) {
  const { t } = useLanguage();
  const id = useId();
  const [selected, setSelected] = useState(() => files.map(() => true));
  return (
    <AppDialog label={id} onClose={close}>
      <h2 id={id}>{t('Workflow inputs')}</h2>
      <p>
        {t(
          'Select only the files needed on every run. Uncheck finished examples and add them as references in trial setup.',
        )}
      </p>
      <div className="trial-layout">
        {files.map((name, index) => (
          <label className="file-chip" key={index}>
            <input
              type="checkbox"
              checked={selected[index]}
              onChange={() => setSelected(selected.map((v, i) => (i === index ? !v : v)))}
            />
            <FileTypeIcon filename={name} />
            <span>{name}</span>
          </label>
        ))}
        <div className="form-actions">
          <Button onClick={close}>{t('Cancel')}</Button>
          <Button
            tone="primary"
            disabled={!selected.some(Boolean)}
            onClick={() => prepare(selected.flatMap((v, i) => (v ? [i] : [])))}
          >
            {t('Prepare trial')}
          </Button>
        </div>
      </div>
    </AppDialog>
  );
}
