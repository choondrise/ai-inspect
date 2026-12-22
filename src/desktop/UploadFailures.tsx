import { Button } from '../shared/ui';
import { useLanguage } from '../shared/language';
import type { VisualFailure } from './contract';

const reasons = {
  size: [
    'Check the 24 MiB input total and 32 MiB preview limit per file.',
    'Provjerite ograničenje od 24 MiB ukupno i 32 MiB po pregledu.',
  ],
  invalid: [
    'Check the file format and password protection.',
    'Provjerite oblik datoteke i zaštitu lozinkom.',
  ],
  busy: ['Server busy. Try again shortly.', 'Poslužitelj je zauzet. Pokušajte uskoro.'],
  unavailable: ['Preview service unavailable.', 'Usluga pregleda nije dostupna.'],
  limit: [
    'Preview limit reached. Try a smaller batch.',
    'Ograničenje pregleda je dosegnuto. Pokušajte s manje datoteka.',
  ],
  read: [
    'Could not read the file. Check access.',
    'Nije moguće pročitati datoteku. Provjerite pristup.',
  ],
} as const;
export function UploadFailures({
  files,
  retry,
  dismiss,
}: {
  files: VisualFailure[];
  retry: () => void;
  dismiss: () => void;
}) {
  const hr = useLanguage().locale === 'hr';
  return (
    <section className="upload-failures">
      <div role="alert">
        <strong>{hr ? 'Dokumenti koji nisu dodani' : 'Documents not added'}</strong>
        <ul>
          {files.map(({ name, reason }, i) => (
            <li key={i}>
              <bdi>{name}</bdi> · {reasons[reason][hr ? 1 : 0]}
            </li>
          ))}
        </ul>
      </div>
      <Button onClick={retry}>{hr ? 'Ponovno odaberi datoteke' : 'Choose files again'}</Button>
      <Button tone="quiet" onClick={dismiss}>
        {hr ? 'Zatvori' : 'Dismiss'}
      </Button>
    </section>
  );
}
