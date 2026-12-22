import { validName } from './transferModel';
import { useLanguage } from '../../../shared/language';
import { useState, useRef } from 'react';
import { Pencil, Download, Check, X } from 'lucide-react';
import { FileTypeIcon } from '../FileTypeIcon';
function focusName(node: HTMLInputElement | null) {
  node?.focus();
  node?.select();
}
export function ResultFile({
  name,
  label,
  selected,
  open,
  rename,
  download,
  disabled,
  busy,
}: {
  name: string;
  label: string;
  selected: boolean;
  open: () => void;
  rename: (name: string) => boolean;
  download: () => void;
  disabled: boolean;
  busy: boolean;
}) {
  const hr = useLanguage().locale === 'hr';
  const l = (en: string, local: string) => (hr ? local : en);
  const [edit, set] = useState(false);
  const [error, warn] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const suffix = name.slice(name.lastIndexOf('.'));
  function close() {
    set(false);
    warn('');
    requestAnimationFrame(() => trigger.current?.focus());
  }
  return (
    <div className="out-row" data-current={selected}>
      {edit ? (
        <form
          inert={busy}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              close();
            }
          }}
          onSubmit={(e) => {
            e.preventDefault();
            const stem = e.currentTarget.querySelector('input')!.value.trim();
            if (!validName(stem + suffix))
              return warn(l('Enter a valid file name.', 'Unesite valjan naziv datoteke.'));
            if (!rename(stem + suffix))
              return warn(l('That name is already in use.', 'Naziv je već zauzet.'));
            close();
          }}
        >
          <label>
            <input
              ref={focusName}
              name="stem"
              aria-label={l('File name', 'Naziv datoteke')}
              defaultValue={name.slice(0, -suffix.length)}
              maxLength={119}
              onChange={() => warn('')}
            />
            <small>{suffix}</small>
          </label>
          <button
            aria-label={l('Save name', 'Spremi naziv')}
            title={l('Save name', 'Spremi naziv')}
          >
            <Check />
          </button>
          <button
            type="button"
            aria-label={l('Cancel rename', 'Odustani od preimenovanja')}
            title={l('Cancel rename', 'Odustani od preimenovanja')}
            onClick={close}
          >
            <X />
          </button>
        </form>
      ) : (
        <>
          <button className="out-link" aria-pressed={selected} title={name} onClick={open}>
            <FileTypeIcon filename={name} />
            <span>
              <strong>{name}</strong>
              <small>{label}</small>
            </span>
          </button>
          <button
            ref={trigger}
            title={l('Rename', 'Preimenuj')}
            aria-label={l('Rename ', 'Preimenuj ') + name}
            disabled={busy}
            onClick={() => set(true)}
          >
            <Pencil />
          </button>
          <button
            title={l('Download', 'Preuzmi')}
            aria-label={l('Download ', 'Preuzmi ') + name}
            disabled={busy || disabled}
            onClick={download}
          >
            <Download />
          </button>
        </>
      )}
      {error && <div role="alert">{error}</div>}
    </div>
  );
}
