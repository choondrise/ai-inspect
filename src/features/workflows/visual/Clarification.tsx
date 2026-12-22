import { type ReactNode, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleHelp,
  Link2,
  PencilLine,
} from 'lucide-react';
import { Button } from '../../../shared/ui';
import { useLanguage } from '../../../shared/language';
import { FileTypeIcon } from '../FileTypeIcon';
import type { Picked } from './selection';
import { SourceText, type InstructionForm } from './SourceText';
import './clarification.css';

import type { Question, ResponseChoice } from './questions';
type Props = {
  question: Question;
  feedback?: ReactNode;
  discard?: () => void;
  choice: ResponseChoice;
  choose: (value: ResponseChoice) => void;
  show: (location: Picked) => void;
  active: Picked | undefined;
  form: InstructionForm;
  sources: Picked[];
  remove: (index: number) => void;
  picking: boolean;
  toggle: () => void;
  answer: () => void;
  index: number;
  count: number;
  completed: number;
  navigate: (index: number) => void;
  previewMore: (() => void) | undefined;
};

export function Clarification({
  question,
  feedback,
  discard,
  choice,
  choose,
  show,
  active,
  form,
  sources,
  remove,
  picking,
  toggle,
  answer,
  index,
  count,
  completed,
  navigate,
  previewMore,
}: Props) {
  const hr = useLanguage().locale === 'hr';
  const response = useRef<HTMLDivElement>(null);
  const manual = !question.options.length || choice === 'manual';
  const option = typeof choice === 'number' ? question.options[choice] : undefined;
  const multiple = count > 1;
  function submit() {
    if (option) answer();
    else if (manual && !picking) void form.handleSubmit(() => answer())();
  }
  return (
    <>
      {multiple && (
        <div className="clarify-navigation">
          <Button
            tone="quiet"
            aria-label={hr ? 'Prethodno pitanje' : 'Previous question'}
            disabled={index === 0}
            onClick={() => navigate(index - 1)}
          >
            <ArrowLeft size={18} />
          </Button>
          <div role="status" aria-atomic="true">
            <h2>
              {hr ? 'Pitanje' : 'Question'} {index + 1} {hr ? 'od' : 'of'} {count}
            </h2>
            <small>
              {hr ? 'Odgovoreno' : 'Answered'} {completed}/{count}
            </small>
          </div>
          <Button
            tone="quiet"
            aria-label={hr ? 'Sljedeće pitanje' : 'Next question'}
            disabled={index === count - 1}
            onClick={() => navigate(index + 1)}
          >
            <ArrowRight size={18} />
          </Button>
        </div>
      )}
      <div key={index} className="vp-stack guide clarification">
        {feedback}
        {!multiple && (
          <h2>
            <CircleHelp size={19} />
            {hr ? 'Codex ima pitanje' : 'Codex has a question'}
          </h2>
        )}
        <div className="clarify-prompt">
          <strong>{question.prompt}</strong>
          {question.detail && <p>{question.detail}</p>}
        </div>
        {!!question.locations.length && (
          <div className="clarify-section">
            <strong>{hr ? 'Pogledajte u dokumentu' : 'Show in document'}</strong>
            <div className="clarify-locations">
              {question.locations.map(({ name, pick }) => (
                <button
                  key={name}
                  type="button"
                  aria-current={active?.file === pick.file && active.label === pick.label}
                  onClick={() => show(pick)}
                >
                  <FileTypeIcon filename={pick.file} />
                  <span>
                    {name}
                    <small>
                      {pick.file} · {pick.label}
                    </small>
                  </span>
                  <ArrowUpRight size={16} />
                </button>
              ))}
            </div>
          </div>
        )}
        {!!question.options.length && (
          <fieldset className="clarify-section">
            <legend>{hr ? 'Kako nastaviti?' : 'How should I proceed?'}</legend>
            {question.options.map(({ label }, index) => (
              <label key={label}>
                <input
                  type="radio"
                  name="clarification"
                  checked={choice === index}
                  onChange={() => choose(index)}
                />
                {label}
              </label>
            ))}
            <label>
              <input
                type="radio"
                name="clarification"
                checked={manual}
                onChange={() => {
                  choose('manual');
                  requestAnimationFrame(() =>
                    response.current?.scrollIntoView({ block: 'nearest' }),
                  );
                }}
              />
              <PencilLine size={15} />
              {hr ? 'Napisat ću upute' : 'Write my own instructions'}
            </label>
          </fieldset>
        )}
        {option && option.label !== option.text && <p role="status">{option.text}</p>}
        {manual && (
          <div ref={response} className="clarify-section">
            <SourceText
              form={form}
              sources={sources}
              remove={remove}
              hr={hr}
              excel={false}
              placeholder={
                discard
                  ? hr
                    ? 'Opišite što želite…'
                    : 'Describe what you want…'
                  : hr
                    ? 'Npr. Izračunaj postotak i zaokruži ga na cijeli broj.'
                    : 'Example: Calculate the percentage and round to a whole number.'
              }
            />
            <Button
              tone="quiet"
              onClick={() => {
                toggle();
                requestAnimationFrame(() => response.current?.scrollIntoView({ block: 'end' }));
              }}
            >
              <Link2 size={16} />
              {picking
                ? hr
                  ? 'Odustani od odabira'
                  : 'Cancel source selection'
                : hr
                  ? 'Odaberi izvor'
                  : 'Choose source'}
            </Button>
            {picking && (
              <p role="status">
                {hr
                  ? 'Odaberite ćelije ili tekst u bilo kojoj datoteci.'
                  : 'Select cells or text in any file to include in your answer.'}
              </p>
            )}
          </div>
        )}
      </div>
      <div className="vp-actions guide-footer">
        {previewMore && (
          <Button className="preview-more" tone="quiet" onClick={previewMore}>
            {hr ? 'Isprobaj dva pitanja' : 'Preview two questions'}
            <ArrowRight size={15} />
          </Button>
        )}
        <small>
          {discard
            ? hr
              ? 'Slanjem odgovora nastavljate obradu.'
              : 'Sending your answers resumes processing.'
            : multiple
              ? completed === count
                ? hr
                  ? 'Pregledajte odgovore strelicama prije spremanja.'
                  : 'Use the arrows to review your answers before saving.'
                : hr
                  ? 'Strelicama se možete vratiti na neodgovorena pitanja.'
                  : 'Use the arrows to visit unanswered questions.'
              : hr
                ? 'Odgovor ažurira uputu. Obradu pokrećete zasebno.'
                : 'Saving updates the instruction. You start processing separately.'}
        </small>
        <Button
          tone="primary"
          disabled={picking || (multiple ? completed !== count : !option && !manual)}
          onClick={submit}
        >
          <Check size={16} />
          {discard
            ? hr
              ? 'Pošalji i nastavi'
              : 'Send and continue'
            : multiple
              ? hr
                ? 'Spremi sve odgovore'
                : 'Save all answers'
              : hr
                ? 'Spremi odgovor'
                : 'Save answer'}
        </Button>
        {discard && (
          <Button className="preview-more" tone="quiet" onClick={discard}>
            {hr ? 'Natrag na upute' : 'Back to instructions'}
          </Button>
        )}
      </div>
    </>
  );
}
