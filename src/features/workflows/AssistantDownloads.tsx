import { ArrowDownToLine } from 'lucide-react';
import { useLanguage } from '../../shared/language';
import { Button } from '../../shared/ui';
import { FileTypeIcon } from './FileTypeIcon';

export function AssistantDownloads({
  names,
  archivedCount,
  saving,
  onSave,
}: {
  names: readonly string[];
  archivedCount?: number | undefined;
  saving: boolean;
  onSave: (index: number) => void;
}) {
  const { t, locale, countLabel } = useLanguage();
  return (
    <ul
      className="assistant-files"
      aria-label={locale === 'hr' ? 'Datoteke asistenta' : 'Files from the assistant'}
    >
      {names.map((name, index) => {
        const label = t('Download') + ' ' + name;
        return (
          <li className="assistant-file" key={name}>
            <FileTypeIcon filename={name} />
            <div className="assistant-file-details">
              <span>{name}</span>
              {archivedCount !== undefined && <small>{countLabel(archivedCount, 'file')}</small>}
            </div>
            <Button
              className="assistant-file-download"
              aria-label={label}
              title={label}
              disabled={saving}
              onClick={() => onSave(index)}
            >
              <ArrowDownToLine size={16} aria-hidden="true" />
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
