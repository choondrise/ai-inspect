import type { ReactNode } from 'react';
import { Check, Download } from 'lucide-react';
import { Button } from '../../../shared/ui';
import { useLanguage } from '../../../shared/language';

type Props = {
  children: ReactNode;
  feedback?: ReactNode;
  saved?: ReactNode;
  stop?: ReactNode;
  approved: boolean;
  disabled: boolean;
  correct: () => void;
  approve: () => void;
  download: () => void;
};

export function ResultsSidebar({
  children,
  feedback,
  saved,
  stop,
  approved,
  disabled,
  correct,
  approve,
  download,
}: Props) {
  const hr = useLanguage().locale === 'hr';
  const l = (en: string, local: string) => (hr ? local : en);
  return (
    <>
      <div className="vp-stack">
        {feedback}
        <h2>{l('Review changes', 'Pregled promjena')}</h2>
        {children}
        <Button disabled={!!stop} onClick={correct}>
          {l('Request corrections', 'Zatraži ispravke')}
        </Button>
        {saved}
      </div>
      <div className="vp-actions">
        {approved ? (
          <strong>
            <Check size={16} /> {l('Approved', 'Odobreno')}
          </strong>
        ) : (
          <Button disabled={disabled} onClick={approve}>
            {l('Approve results', 'Odobri rezultate')}
          </Button>
        )}
        <div className="visual-download">
          <Button tone="primary" disabled={!!stop || !approved || disabled} onClick={download}>
            <Download size={17} />{' '}
            {stop ? l('Downloading…', 'Preuzimanje…') : l('Download all', 'Preuzmi sve')}
          </Button>
          {stop}
        </div>
      </div>
    </>
  );
}
