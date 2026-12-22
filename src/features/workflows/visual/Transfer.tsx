import { useState } from 'react';
import {
  ArrowUpFromLine,
  ArrowDownToLine,
  Check,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  WifiOff,
  Square,
  X,
} from 'lucide-react';
import { FileTypeIcon } from '../FileTypeIcon';
import { useLanguage } from '../../../shared/language';
import { totals, type TransferState, type TransferItem } from './transferModel';
import './transfer.css';
export function Stop({ stop }: { stop: () => void }) {
  return (
    <button className="tx-stop" onClick={stop}>
      <Square size={12} fill="currentColor" />
      {useLanguage().locale === 'hr' ? 'Zaustavi' : 'Stop'}
    </button>
  );
}
export function Transfer({
  value,
  stop,
  retry,
  dismiss,
}: {
  value: TransferState;
  stop: () => void;
  retry: () => void;
  dismiss: () => void;
}) {
  const [fold, toggle] = useState(false);
  const hr = useLanguage().locale === 'hr';
  const l = (en: string, local: string) => (hr ? local : en);
  const { files, down, state, remaining } = value;
  const { total, bytes, percent } = totals(files);
  const done = state === 'done',
    error = state === 'error',
    stopped = state === 'stopped',
    action = error || stopped;
  const Icon = error
    ? WifiOff
    : done
      ? Check
      : stopped
        ? Square
        : down
          ? ArrowDownToLine
          : ArrowUpFromLine;
  const name = down ? l('Download', 'Preuzimanje') : l('Upload', 'Slanje');
  const count = files.length + (files.length === 1 ? ' file' : ' files');
  const status = action
    ? name + (error ? l(' interrupted', ' prekinuto') : l(' stopped', ' zaustavljeno'))
    : done
      ? l(
          count + (down ? ' downloaded' : ' uploaded'),
          (down ? 'Preuzeto' : 'Poslano') + ' · ' + files.length,
        )
      : l((down ? 'Downloading' : 'Uploading') + ' ' + count, name + ' · ' + files.length);
  const labels: Record<TransferItem['phase'], string> = {
    waiting: l('Waiting', 'Na čekanju'),
    reading: l('Reading', 'Čitanje'),
    sending: '',
    preparing: l('Preparing preview', 'Priprema pregleda'),
    verifying: l('Verifying', 'Provjera'),
    done: l('Complete', 'Dovršeno'),
    failed: l('Failed', 'Neuspješno'),
  };
  const phase = files.find((f) => ['reading', 'verifying', 'preparing'].includes(f.phase))?.phase;
  const unit = total >= 1000000 ? 1000000 : 1000;
  const format = (n: number) =>
    (n / unit).toLocaleString(hr ? 'hr-HR' : 'en-US', {
      maximumFractionDigits: 1,
      minimumFractionDigits: 1,
    });
  return (
    <section className="tx" data-kind={action ? 'warn' : done ? 'ok' : 'busy'} aria-label={name}>
      <div className="tx-line">
        <span className="tx-icon">
          <Icon size={20} />
        </span>
        <div className="tx-name">
          <strong role="status">{status}</strong>
          <small>
            {done
              ? down
                ? l('Saved on this device', 'Spremljeno na uređaju')
                : l('Ready to preview', 'Spremno za pregled')
              : total
                ? format(bytes) +
                  l(' of ', ' od ') +
                  format(total) +
                  (unit === 1000 ? ' KB' : ' MB')
                : name}
          </small>
        </div>
        {!done && total > 0 && <b>{percent}%</b>}
        <button
          aria-label={
            done || action
              ? l('Dismiss', 'Zatvori')
              : fold
                ? l('Show file details', 'Prikaži pojedinosti')
                : l('Hide file details', 'Sakrij pojedinosti')
          }
          aria-expanded={done || action ? undefined : !fold}
          onClick={done || action ? dismiss : () => toggle(!fold)}
        >
          {done || action ? <X /> : fold ? <ChevronDown /> : <ChevronUp />}
        </button>
      </div>
      {!done && (
        <>
          <div
            className="tx-track"
            role="progressbar"
            aria-label={name}
            aria-valuenow={total ? percent : undefined}
          >
            <div style={{ transform: 'scaleX(' + percent / 100 + ')' }} />
          </div>
          {(!fold || action) && (
            <ul>
              {files.map(({ name: file, size, phase: p, bytes: n }, i) => (
                <li key={i}>
                  <FileTypeIcon filename={file} />
                  <span title={file}>{file}</span>
                  {p === 'done' ? (
                    <Check className="tx-check" aria-label={labels.done} size={17} />
                  ) : (
                    <small>
                      {action && p !== 'failed'
                        ? l('Incomplete', 'Nedovršeno')
                        : p === 'sending' && size
                          ? Math.floor((n / size) * 100) + '%'
                          : labels[p]}
                    </small>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="tx-retry">
            <small>
              {action
                ? l('Choose files or a location again.', 'Ponovno odaberite datoteke ili mapu.')
                : phase
                  ? labels[phase]
                  : remaining
                    ? l('About ' + remaining + ' seconds left', 'Preostalo oko ' + remaining + ' s')
                    : l('Estimating time…', 'Procjena vremena…')}
            </small>
            {action ? (
              <button onClick={retry}>
                <RotateCcw size={15} />
                {error ? l('Retry', 'Pokušaj ponovno') : l('Restart', 'Pokreni ponovno')}
              </button>
            ) : (
              !down && <Stop stop={stop} />
            )}
          </div>
        </>
      )}
    </section>
  );
}
