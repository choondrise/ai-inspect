import { Button } from '../shared/ui';
import { useLanguage } from '../shared/language';
import type { VisualFailure } from './contract';

const reasons = {
  size: [
    'Keep the original files under 24 MiB combined.',
    'Ukupna veličina izvornih datoteka smije biti do 24 MiB.',
  ],
  previewLimit: [
    'This file exceeds a preview limit. Try a copy with fewer sheets, rows or images.',
    'Datoteka prelazi ograničenje pregleda. Pokušajte s kopijom s manje listova, redaka ili slika.',
  ],
  invalid: [
    'Check the file format and password protection. Try saving a new copy in Office.',
    'Provjerite format i zaštitu lozinkom. Spremite novu kopiju u programu Office.',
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
