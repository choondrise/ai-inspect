import { FolderOpen } from 'lucide-react';
import { useLanguage } from '../../shared/language';
import { Button } from '../../shared/ui';
import { FileTypeIcon } from './FileTypeIcon';
import './inputHeading.css';

export type FolderChoice = { name: string; choose: () => void };
export function InputHeading({
  label,
  filename,
  folder,
}: {
  label: string;
  filename: string;
  folder?: FolderChoice | undefined;
}) {
  const { t } = useLanguage();
  return (
    <div className="input-heading">
      <span className="field-name">
        <FileTypeIcon filename={filename} />
        {label}
      </span>
      {folder && (
        <Button
          tone="quiet"
          title={folder.name || t('Choose folder')}
          aria-label={t('Choose folder') + ' · ' + label}
          aria-description={folder.name || undefined}
          onClick={folder.choose}
        >
          <FolderOpen size={16} />
          <span>{folder.name || t('Choose folder')}</span>
        </Button>
      )}
    </div>
  );
}
