import type { ReactNode } from 'react';
import { ArrowRight, Check, Link2, MousePointerClick, Plus, Trash2 } from 'lucide-react';
import { Button } from '../../../shared/ui';
import { useLanguage } from '../../../shared/language';
import { FileTypeIcon } from '../FileTypeIcon';
import { reference, workbook, type Picked, type Rule } from './selection';
import { ReferenceText } from './ReferenceEditor';
import { SourceText, type InstructionForm } from './SourceText';
import './guidedSidebar.css';

type Props = {
  feedback?: ReactNode;
  form: InstructionForm;
  target: Picked | undefined;
  sources: Picked[];
  rules: Rule[];
  editing: Rule | undefined;
  link: boolean;
  draft: boolean;
  clear: () => void;
  save: (text: string) => void;
  edit: (r: Rule) => void;
  discard: (r: Rule) => void;
  toggle: () => void;
  remove: (index: number) => void;
  start: () => void;
};

function Location({ pick, target = false }: { pick: Picked; target?: boolean }) {
  return (
    <span className="guide-place">
      <FileTypeIcon filename={pick.file} />
      <span className={target ? 'vp-target' : undefined}>
        {pick.file} · {pick.label}
      </span>
    </span>
  );
}

export function GuidedSidebar({
  form,
  feedback,
  target,
  sources,
  rules,
  editing,
  link,
  draft,
  clear,
  save,
  edit,
  discard,
  toggle,
  remove,
  start,
}: Props) {
  const hr = useLanguage().locale === 'hr';
  const ready = !!rules.length && !draft;
  const title = editing
    ? hr
      ? 'Uredi uputu'
      : 'Edit instruction'
    : hr
      ? 'Nova uputa'
      : 'New instruction';
  return (
    <>
      <div className="vp-stack guide">
        {feedback}
        <h2>{title}</h2>
        <form onSubmit={(event) => void form.handleSubmit(({ text }) => save(text))(event)}>
          {target ? (
            <>
              <strong>{hr ? 'Mjesto promjene' : 'Change here'}</strong>
              <Location pick={target} target />
              <div className="guide-link">
                <Button tone="quiet" onClick={toggle}>
                  <Link2 size={16} />
                  {link
                    ? hr
                      ? 'Odustani od odabira'
                      : 'Cancel source selection'
                    : hr
                      ? 'Odaberi izvor'
                      : 'Select source'}
                </Button>
                <small>
                  {link
                    ? hr
                      ? 'Odaberite podatke u bilo kojoj datoteci. Mjesto promjene ostaje isto.'
                      : 'Pick cells or text in any file. Your change stays in place.'
                    : !sources.length
                      ? hr
                        ? 'Samo ako trebate podatke iz drugog dijela dokumenta ili druge datoteke.'
                        : 'Optional. Use this to get information from somewhere else.'
                      : null}
                </small>
              </div>
            </>
          ) : (
            <div className="guide-pick">
              <MousePointerClick size={22} />
              <div>
                <strong>{hr ? 'Odaberite mjesto promjene' : 'Select what to change'}</strong>
                <p>
                  {hr
                    ? 'Kliknite ćeliju u Excelu ili označite tekst u Wordu.'
                    : 'Click a cell in Excel or highlight text in Word.'}
                </p>
              </div>
            </div>
          )}
          <SourceText
            form={form}
            sources={sources}
            remove={remove}
            hr={hr}
            excel={!target || workbook(target.file)}
          />
          <div className="guide-buttons">
            {draft && (
              <Button tone="quiet" onClick={clear}>
                {hr ? 'Odbaci' : 'Discard'}
              </Button>
            )}
            <Button type="submit" tone={target ? 'primary' : 'default'} disabled={!target || link}>
              {editing ? <Check size={16} /> : <Plus size={16} />}
              {editing
                ? hr
                  ? 'Spremi promjene'
                  : 'Save changes'
                : hr
                  ? 'Dodaj uputu'
                  : 'Add instruction'}
            </Button>
          </div>
        </form>
        <div className="guide-list">
          <h2>
            {hr ? 'Upute' : 'Instructions'} <span>{rules.length}</span>
          </h2>
          {!rules.length && (
            <p>{hr ? 'Ovdje ćete vidjeti dodane upute.' : 'Your instructions will appear here.'}</p>
          )}
          {rules.map((r, i) => (
            <div className="vp-rule" key={i} data-active={editing === r}>
              <button
                disabled={draft}
                onClick={(e) => {
                  e.currentTarget.closest('.guide')?.scrollTo(0, 0);
                  edit(r);
                  requestAnimationFrame(() => form.setFocus('text'));
                }}
              >
                <Location pick={r.target} />
                <span>
                  <ReferenceText tokens={r.sources.map(reference)} text={r.text} />
                </span>
                {r.sources.map(
                  (s, j) =>
                    !r.text.includes(reference(s)) && (
                      <small key={j}>
                        <Link2 size={13} /> {s.file} · {s.label}
                      </small>
                    ),
                )}
              </button>
              <Button
                tone="quiet"
                aria-label={(hr ? 'Izbriši uputu ' : 'Delete instruction ') + (i + 1)}
                onClick={() => discard(r)}
              >
                <Trash2 size={15} />
              </Button>
            </div>
          ))}
        </div>
      </div>
      <div className="vp-actions guide-footer">
        {draft && (
          <small>
            {hr
              ? 'Spremite ili odbacite uputu prije početka.'
              : 'Save or discard your draft before starting.'}
          </small>
        )}
        <Button tone="primary" disabled={!ready} onClick={start}>
          {hr ? 'Pokreni obradu' : 'Start processing'}
          <ArrowRight size={16} />
        </Button>
      </div>
    </>
  );
}
