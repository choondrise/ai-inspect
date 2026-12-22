import { useRef, useState } from 'react';
import { GripVertical, X } from 'lucide-react';
import { ReferenceEditor, type EditorHandle } from './ReferenceEditor';
import { useController, type UseFormReturn } from 'react-hook-form';
import { FileTypeIcon } from '../FileTypeIcon';
import { Button } from '../../../shared/ui';
import { reference, type Picked } from './selection';

export type InstructionForm = UseFormReturn<{ text: string }>;

export function SourceText({
  form,
  sources,
  remove,
  hr,
  excel,
  placeholder,
}: {
  form: InstructionForm;
  sources: Picked[];
  remove: (index: number) => void;
  hr: boolean;
  excel: boolean;
  placeholder?: string;
}) {
  const editor = useRef<EditorHandle>(null);
  const [dragging, setDragging] = useState(false);
  const {
    field,
    fieldState: { error },
  } = useController({ name: 'text', control: form.control });
  const text = field.value;
  return (
    <>
      {sources.length > 0 && (
        <div className="guide-sources">
          <small>
            {hr
              ? 'Kliknite ili povucite izvor u uputu.'
              : 'Click or drag a source into your instruction.'}
          </small>
          {sources.map((s, i) => (
            <div className="guide-source" key={i}>
              <button
                type="button"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', reference(s));
                  e.dataTransfer.effectAllowed = 'copy';
                  setDragging(true);
                }}
                onDragEnd={() => setDragging(false)}
                onClick={() => editor.current?.insert(reference(s))}
              >
                <GripVertical size={16} />
                <FileTypeIcon filename={s.file} />
                <span>
                  {s.file} · {s.label}
                </span>
              </button>
              <Button
                tone="quiet"
                aria-label={(hr ? 'Ukloni ' : 'Remove ') + s.file + ' · ' + s.label}
                onClick={() => {
                  if (!sources.some((other, j) => i !== j && reference(other) === reference(s)))
                    form.setValue('text', text.replaceAll(reference(s), ''));
                  remove(i);
                }}
              >
                <X size={15} />
              </Button>
            </div>
          ))}
        </div>
      )}
      <strong id="guide-text-label">{hr ? 'Što treba promijeniti?' : 'What should happen?'}</strong>
      <ReferenceEditor
        ref={(handle) => {
          editor.current = handle;
          field.ref(handle);
        }}
        text={text}
        tokens={sources.map(reference)}
        id="guide-text"
        invalid={!!error}
        dragging={dragging}
        onChange={field.onChange}
        onBlur={field.onBlur}
        placeholder={
          placeholder ??
          (excel
            ? hr
              ? 'Npr. Prikaži rezultat kao postotak.'
              : 'Example: Show the total as a percentage.'
            : hr
              ? 'Npr. Zamijeni ime s Ana Marić.'
              : 'Example: Replace this name with Ana Marić.')
        }
      />
      {error && (
        <span role="alert">
          {error.type === 'too_big'
            ? hr
              ? 'Unesite do 12.000 znakova.'
              : 'Enter up to 12,000 characters.'
            : hr
              ? 'Opišite promjenu.'
              : 'Describe the change first.'}
        </span>
      )}
    </>
  );
}
