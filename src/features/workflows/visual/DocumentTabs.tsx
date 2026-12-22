import { useLayoutEffect, useRef, useState } from 'react';
import { useLanguage } from '../../../shared/language';
import { Plus, X } from 'lucide-react';
import { AppDialog } from '../AppDialog';
import { Button } from '../../../shared/ui';
import { FileTypeIcon } from '../FileTypeIcon';
import { files, type FileName } from './example';

export function AddDocuments({
  upload,
  close,
}: {
  upload: (names: string[]) => void;
  close: () => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(false);
  return (
    <AppDialog label="vp-add-title" onClose={close} className="vp-dialog">
      <h2 id="vp-add-title">Add documents</h2>
      <p>Choose Word or Excel files. This offline preview uses filenames and sample data only.</p>
      <input
        hidden
        ref={picker}
        type="file"
        multiple
        accept=".docx,.xls,.xlsm,.xlsx"
        onChange={(event) => {
          const names = Array.from(event.currentTarget.files ?? [], (f) => f.name);
          event.currentTarget.value = '';
          if (!names.length) return;
          if (names.some((name) => !/^.+\.(xls[xm]?|docx)$/i.test(name))) setError(true);
          else upload(names);
        }}
      />
      <Button tone="primary" onClick={() => picker.current?.click()}>
        Choose files
      </Button>
      {error && <p role="alert">Select only .docx, .xls, .xlsm and .xlsx files.</p>}
      <strong>Or add a sample</strong>
      {files.map((name) => (
        <Button key={name} onClick={() => upload([name])}>
          <FileTypeIcon filename={name} />
          {name}
        </Button>
      ))}
      <Button tone="quiet" onClick={close}>
        Cancel
      </Button>
    </AppDialog>
  );
}

export function DocumentTabs({
  aliases = {},
  documents,
  file,
  review,
  choose,
  add,
  remove,
}: {
  aliases?: Record<string, string>;
  documents: FileName[];
  file: FileName;
  review: boolean;
  choose: (name: FileName) => void;
  add: () => void;
  remove: (name: FileName) => void;
}) {
  const hr = useLanguage().locale === 'hr';
  const addLabel = hr ? 'Dodaj dokumente' : 'Add documents';
  const removeLabel = hr ? 'Ukloni ' : 'Remove ';
  const selected = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    selected.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [file]);
  return (
    <div className="vp-documents">
      <div className="vp-tabs">
        {documents.map((f) => (
          <div key={f} className="vp-tab" data-active={file === f}>
            <button
              ref={file === f ? selected : null}
              aria-pressed={file === f}
              title={aliases[f] ?? f}
              onClick={() => choose(f)}
            >
              <FileTypeIcon filename={f} />
              <span className="vp-name">{aliases[f] ?? f}</span>
            </button>
            {!review && (
              <button
                aria-label={removeLabel + f}
                title={removeLabel + f}
                onClick={() => remove(f)}
              >
                <X size={15} />
              </button>
            )}
          </div>
        ))}
      </div>
      {!review && (
        <Button aria-label={addLabel} title={addLabel} onClick={add}>
          <Plus size={18} />
        </Button>
      )}
    </div>
  );
}
