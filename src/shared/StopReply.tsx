import { useLanguage } from './language';
import { Square } from 'lucide-react';
import { Button } from './ui';

export function StopReply({ onStop }: { onStop: () => void }) {
  const { t } = useLanguage();
  return (
    <Button className="button-icon" aria-label={t('Stop')} title={t('Stop')} onClick={onStop}>
      <Square size={16} color="var(--error)" fill="var(--error)" aria-hidden="true" />
    </Button>
  );
}
