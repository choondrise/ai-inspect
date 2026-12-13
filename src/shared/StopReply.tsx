import { Square } from 'lucide-react';
import { Button } from './ui';

export function StopReply({ onStop }: { onStop: () => void }) {
  return (
    <Button className="button-icon" aria-label="Stop" title="Stop" onClick={onStop}>
      <Square size={16} color="var(--error)" fill="var(--error)" aria-hidden="true" />
    </Button>
  );
}
