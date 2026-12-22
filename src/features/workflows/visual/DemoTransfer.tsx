import { useEffect, useState } from 'react';
import { Transfer, Stop } from './Transfer';
import type { TransferState } from './transferModel';
function sample(names: string[], progress: number, down: boolean): TransferState {
  return {
    state: down && progress === 100 ? 'done' : 'running',
    down,
    files: names.map((name, i) => {
      const bytes = Math.max(0, Math.min(100, progress * names.length - i * 100)) * 10000;
      return {
        name,
        size: 1000000,
        bytes,
        phase:
          bytes === 1000000
            ? progress === 100 && !down
              ? 'preparing'
              : 'done'
            : bytes
              ? 'sending'
              : 'waiting',
      };
    }),
  };
}
export function DemoUpload({
  names,
  progress,
  cancel,
}: {
  names: string[];
  progress: number;
  cancel: () => void;
}) {
  return (
    <Transfer
      value={sample(names, progress, false)}
      stop={cancel}
      retry={cancel}
      dismiss={cancel}
    />
  );
}
export function useDemoDownload() {
  const [names, set] = useState<string[]>([]);
  const [progress, advance] = useState(0);
  const [stopped, stop] = useState(false);
  const busy = names.length > 0 && progress < 100 && !stopped;
  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => advance((n) => Math.min(n + 2, 100)), 100);
    return () => clearInterval(id);
  }, [busy]);
  function start(files: string[]) {
    set(files);
    advance(0);
    stop(false);
  }
  function clear() {
    set([]);
  }
  const value = sample(names, progress, true);
  if (stopped) value.state = 'stopped';
  return {
    busy,
    start,
    clear,
    button: busy && <Stop stop={() => stop(true)} />,
    card: names.length > 0 && (
      <Transfer value={value} stop={() => stop(true)} retry={() => start(names)} dismiss={clear} />
    ),
  };
}
