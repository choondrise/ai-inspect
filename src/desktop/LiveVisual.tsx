import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CloudUpload, PanelRight, Trash2 } from 'lucide-react';
import { Button, Segmented } from '../shared/ui';
import { useLanguage } from '../shared/language';
import { AppDialog } from '../features/workflows/AppDialog';
import { DocumentTabs } from '../features/workflows/visual/DocumentTabs';
import { Divider } from '../features/workflows/visual/Divider';
import type { Picked, Rule } from '../features/workflows/visual/selection';
import { originalFor, readBatch, visualMessage, type Doc } from './visualPlan';
import { VisualDocument } from './VisualDocument';
import { Feedback } from './Results';
import { LiveActivity } from './LiveActivity';
import type { Task } from './useOperation';
import { message, type Execution } from './workflow';
import '../features/workflows/visual/visual.css';

function describe(p: Picked) {
  return p.file + ' · ' + p.label;
}
function release(files: string[]) {
  void window.inspect
    .workflow({ operation: { kind: 'visualDiscard', files } })
    .catch(() => undefined);
}
type Result = { execution: Execution; docs: Doc[] };
export function LiveVisual({ task, signIn }: { task: Task; signIn: ReactNode }) {
  const hr = useLanguage().locale === 'hr';
  const l = (en: string, local: string) => (hr ? local : en);
  const [inputs, setInputs] = useState<Doc[]>([]);
  const retained = useRef<string[]>([]);
  useEffect(
    () => () => {
      if (retained.current.length) release(retained.current);
    },
    [],
  );
  const [rules, setRules] = useState<Rule[]>([]);
  const [target, setTarget] = useState<Picked>();
  const [sources, setSources] = useState<Picked[]>([]);
  const [link, setLink] = useState(false);
  const [editing, setEditing] = useState<Rule>();
  const [result, setResult] = useState<Result>();
  const [question, setQuestion] = useState<Execution>();
  const [original, showOriginal] = useState(false);
  const [approved, approve] = useState(false);
  const [displayed, setDisplayed] = useState<string[]>([]);
  const reportDisplay = useCallback((id: string, success: boolean) => {
    setDisplayed((ids) => {
      if (ids.includes(id) === success) return ids;
      return success ? [...ids, id] : ids.filter((v) => v !== id);
    });
  }, []);
  const reviewed = result?.docs.every((d) => displayed.includes(d.id));
  const [current, choose] = useState<string>();
  const [sheet, setSheet] = useState('');
  const [offset, move] = useState(0);
  const [open, setOpen] = useState(true);
  const [width, setWidth] = useState(330);
  const [removing, setRemoving] = useState<Doc>();
  const [problem, setProblem] = useState('');
  const {
    register,
    reset,
    watch,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(message), defaultValues: { text: '' } });
  const draft = !!target || !!watch('text').trim();
  const docs = result && !original ? result.docs : inputs;
  const doc = docs.find((d) => d.name === current) ?? docs[0];
  const issue = l(
    'Cannot preview these files. Choose supported, unencrypted DOCX, XLS, XLSM or XLSX documents within the preview limits.',
    'Pregled nije moguć. Odaberite podržane nešifrirane DOCX, XLS, XLSM ili XLSX dokumente unutar ograničenja.',
  );
  function go(name: string, nextSheet = '', row = 0) {
    choose(name);
    setSheet(nextSheet);
    move(row);
  }
  function clear() {
    setTarget(undefined);
    setSources([]);
    setEditing(undefined);
    setLink(false);
    reset({ text: '' });
    setProblem('');
  }
  function pick() {
    setOpen(true);
    setProblem('');
    task.run({ kind: 'visualPick' }, (reply) => {
      const files = reply.visualFiles;
      if (!files?.length) return;
      try {
        const batch = readBatch(files, inputs);
        retained.current = [...retained.current, ...batch.map((d) => d.id)];
        setInputs([...inputs, ...batch]);
        go(batch[0]!.name);
      } catch {
        release(files.map((f) => f.id));
        setProblem(issue);
      }
    });
  }
  function remove(d: Doc) {
    setProblem('');
    task.reset();
    const touches = (r: Rule) => [r.target, ...r.sources].some((p) => p.file === d.name);
    const rest = inputs.filter((f) => f !== d);
    release([d.id]);
    retained.current = rest.map((f) => f.id);
    setInputs(rest);
    setRules(rules.filter((r) => !touches(r)));
    if (
      !rest.length ||
      target?.file === d.name ||
      sources.some((s) => s.file === d.name) ||
      (editing && touches(editing))
    )
      clear();
    if (doc === d) go(rest[0]?.name ?? '');
    setRemoving(undefined);
  }
  function edit(r: Rule) {
    setEditing(r);
    setTarget(r.target);
    setSources(r.sources);
    setLink(false);
    reset({ text: r.text });
    go(r.target.file, r.target.sheet, r.target.y);
  }
  function process(answer?: string) {
    let prompt: string;
    try {
      prompt = answer ?? visualMessage(inputs, rules);
    } catch {
      setProblem(l('Reselect the document fields.', 'Ponovno odaberite polja.'));
      return;
    }
    if (prompt.length > 12000) {
      setProblem(
        l(
          'Shorten the instructions or select less text.',
          'Skratite upute ili odaberite manje teksta.',
        ),
      );
      return;
    }
    setProblem('');
    task.run(
      {
        kind: 'visualRun',
        message: prompt,
        files: inputs.map((f) => f.id),
        ...(question ? { parent: question.id } : {}),
      },
      (reply) => {
        clear();
        setQuestion(undefined);
        if (reply.execution?.question) {
          setQuestion(reply.execution);
          return;
        }
        try {
          const batch = readBatch(reply.visualFiles ?? []);
          if (!batch.length || !reply.execution) throw new Error();
          setDisplayed([]);
          setResult({ execution: reply.execution, docs: batch });
          approve(false);
          showOriginal(false);
          go(batch[0]!.name);
        } catch {
          release([]);
          setProblem(issue);
        }
      },
      () => {
        if (question) {
          setQuestion(undefined);
          clear();
        }
      },
    );
  }
  function correct() {
    release([]);
    setQuestion(undefined);
    setResult(undefined);
    approve(false);
    showOriginal(false);
    clear();
    task.reset();
    go(inputs[0]!.name);
  }
  const title = l('Visual processing', 'Vizualna obrada');
  const feedback = (
    <>
      {problem && <p role="alert">{problem}</p>}
      <Feedback task={task} />
      {signIn}
    </>
  );
  if (task.kind === 'visualRun')
    return (
      <main className="vp vp-activity">
        <h1>{l('Processing documents', 'Obrada dokumenata')}</h1>
        <LiveActivity task={task} screen="reviewWait" visual />
      </main>
    );
  if (task.kind === 'download')
    return (
      <main className="vp vp-center">
        <Feedback task={task} />
      </main>
    );
  if (!doc)
    return (
      <main className="vp vp-center">
        <CloudUpload size={44} />
        <h1>{title}</h1>
        <p>
          {l(
            'Adding Word and Excel files uploads them to your server for read-only preview. Processing starts when you choose Start processing.',
            'Dodavanjem Word i Excel datoteka šaljete ih na poslužitelj radi pregleda. Obradu pokrećete zasebno.',
          )}
        </p>
        <Button tone="primary" disabled={task.pending} onClick={pick}>
          {l('Add documents', 'Dodaj dokumente')}
        </Button>
        {feedback}
      </main>
    );
  const file = doc.name;
  const source = result && !original ? originalFor(doc, inputs, rules) : undefined;
  return (
    <main className="vp" inert={task.pending}>
      <div className="vp-top">
        <h1>{result ? l('Verify documents', 'Provjeri dokumente') : title}</h1>
        {result ? (
          <Segmented
            label={l('File version', 'Verzija')}
            value={original ? 'original' : 'processed'}
            options={[
              { value: 'original', label: l('Original', 'Izvornik') },
              { value: 'processed', label: l('Processed', 'Obrađeno') },
            ]}
            onChange={(v) => {
              showOriginal(v === 'original');
              go(
                v === 'original'
                  ? (source ?? inputs[0]!).name
                  : (result.docs.find((d) => originalFor(d, inputs, rules) === doc)?.name ??
                      result.docs[0]!.name),
              );
            }}
          />
        ) : (
          <small>{l('Read only', 'Samo za čitanje')}</small>
        )}
        <Button
          aria-expanded={open}
          aria-label={l('Toggle instruction panel', 'Prikaži ili sakrij upute')}
          onClick={() => setOpen(!open)}
        >
          <PanelRight size={17} />
        </Button>
      </div>
      <div className="vp-body">
        <div className="vp-view">
          <DocumentTabs
            documents={docs.map((d) => d.name)}
            file={file}
            review={!!result || !!question}
            choose={(name) => go(name)}
            add={pick}
            remove={(name) => setRemoving(inputs.find((d) => d.name === name))}
          />
          <VisualDocument
            key={doc.id}
            {...(result && !original ? { onDisplayed: reportDisplay } : {})}
            doc={doc}
            file={file}
            sheet={sheet}
            changeSheet={(s) => go(file, s)}
            offset={offset}
            move={move}
            original={source}
            review={!!result || !!question}
            processed={!!result && !original}
            active={link || result ? undefined : target}
            assigned={result ? [] : rules.map((r) => r.target)}
            select={(p) => {
              if (link) {
                setSources([...sources, p]);
                setLink(false);
              } else setTarget(p);
              setOpen(true);
            }}
          />
          <div className="vp-hint">
            {link
              ? l('Select a source in any document.', 'Odaberite izvor u bilo kojem dokumentu.')
              : l(
                  'Read-only server preview. Fonts and page breaks may differ.',
                  'Pregled s poslužitelja samo za čitanje. Fontovi i prijelomi stranica mogu se razlikovati.',
                )}
          </div>
        </div>
        {open && (
          <>
            <Divider width={width} setWidth={setWidth} />
            <aside style={{ width }} aria-label={l('Instructions', 'Upute')}>
              <div className="vp-stack">
                {feedback}
                {result ? (
                  <>
                    <h2>{l('Review changes', 'Pregled promjena')}</h2>
                    <p>{result.execution.summary}</p>
                    {!reviewed && (
                      <small>
                        {l(
                          'Open each result to enable approval.',
                          'Otvorite svaki rezultat za odobrenje.',
                        )}
                      </small>
                    )}
                    {source && (
                      <small>
                        {l('Compare with the original file ', 'Usporedite s izvornikom ')}
                        {source.name}
                      </small>
                    )}
                    {result.docs.map((d) => (
                      <Button
                        key={d.id}
                        onClick={() => {
                          showOriginal(false);
                          go(d.name);
                        }}
                      >
                        {d.name}
                      </Button>
                    ))}
                    <Button onClick={correct}>
                      {l('Request corrections', 'Zatraži ispravke')}
                    </Button>
                  </>
                ) : (
                  <>
                    {question ? (
                      <p>{question.summary}</p>
                    ) : (
                      <>
                        <h2>
                          {editing
                            ? l('Edit instruction', 'Uredi uputu')
                            : l('New instruction', 'Nova uputa')}
                        </h2>
                        <div className="vp-target">
                          {target
                            ? describe(target)
                            : l('Select cells or text to begin', 'Odaberite ćelije ili tekst')}
                        </div>
                        {sources.map((s, i) => (
                          <Button
                            key={i}
                            onClick={() => setSources(sources.filter((_, j) => i !== j))}
                          >
                            {describe(s)} ×
                          </Button>
                        ))}
                        {target && (
                          <Button onClick={() => setLink(!link)}>
                            {link
                              ? l('Cancel source selection', 'Odustani od odabira')
                              : l('Select source', 'Odaberi izvor')}
                          </Button>
                        )}
                      </>
                    )}
                    <form
                      onSubmit={(event) =>
                        void handleSubmit(({ text }) => {
                          if (question) {
                            process(text);
                            return;
                          }
                          if (!target || link) return;
                          const rule = { target, sources, text };
                          setRules(
                            editing
                              ? rules.map((r) => (r === editing ? rule : r))
                              : [...rules, rule],
                          );
                          clear();
                        })(event)
                      }
                    >
                      <label>
                        {question
                          ? l('Answer', 'Odgovor')
                          : l('What should happen?', 'Što treba učiniti?')}
                        <textarea rows={3} {...register('text')} />
                      </label>
                      {errors.text && (
                        <span role="alert">
                          {l('Enter up to 12,000 characters.', 'Unesite do 12.000 znakova.')}
                        </span>
                      )}
                      <Button type="submit" disabled={!question && (!target || link)}>
                        {question
                          ? l('Continue', 'Nastavi')
                          : editing
                            ? l('Save changes', 'Spremi promjene')
                            : l('Add instruction', 'Dodaj uputu')}
                      </Button>
                      {(draft || question) && (
                        <Button tone="quiet" onClick={question ? correct : clear}>
                          {l('Discard', 'Odbaci')}
                        </Button>
                      )}
                    </form>
                    {!question && (
                      <>
                        <h2>
                          {l('Instructions', 'Upute')} ({rules.length})
                        </h2>
                        {rules.map((r, i) => (
                          <div className="vp-rule" key={i}>
                            <button disabled={draft} onClick={() => edit(r)}>
                              <strong>
                                {i + 1}. {describe(r.target)}
                              </strong>
                              {r.text}
                              <small>{r.sources.map(describe).join(', ')}</small>
                            </button>
                            <Button
                              tone="quiet"
                              aria-label={l('Delete instruction ', 'Izbriši uputu ') + (i + 1)}
                              onClick={() => {
                                setRules(rules.filter((v) => v !== r));
                                if (editing === r) clear();
                              }}
                            >
                              <Trash2 size={16} />
                            </Button>
                          </div>
                        ))}
                      </>
                    )}
                  </>
                )}
              </div>
              {!question && (
                <div className="vp-actions">
                  {result ? (
                    <>
                      {!approved && (
                        <Button
                          disabled={original || !reviewed}
                          onClick={() =>
                            task.run({ kind: 'visualApprove', id: result.execution.id }, () =>
                              approve(true),
                            )
                          }
                        >
                          {l('Approve results', 'Odobri rezultate')}
                        </Button>
                      )}
                      <Button
                        tone="primary"
                        disabled={!approved || original || !reviewed}
                        onClick={() =>
                          task.run({
                            kind: 'download',
                            id: result.execution.id,
                            ...(result.docs.length === 1 ? { index: 0 } : {}),
                          })
                        }
                      >
                        {l('Download results', 'Preuzmi rezultate')}
                      </Button>
                    </>
                  ) : (
                    <Button
                      tone="primary"
                      disabled={draft || !rules.length}
                      onClick={() => process()}
                    >
                      {l('Start processing', 'Pokreni obradu')}
                    </Button>
                  )}
                </div>
              )}
            </aside>
          </>
        )}
      </div>
      {removing && (
        <AppDialog
          label="remove-visual"
          className="vp-dialog"
          onClose={() => setRemoving(undefined)}
        >
          <h2 id="remove-visual">
            {l('Remove', 'Ukloni')} {removing.name}?
          </h2>
          <p>
            {l(
              'Linked instructions and any draft referencing this file will be discarded.',
              'Povezane upute i nacrt vezan uz ovu datoteku bit će odbačeni.',
            )}
          </p>
          {rules
            .filter((r) => [r.target, ...r.sources].some((p) => p.file === removing.name))
            .map((r, i) => (
              <p key={i}>{r.text}</p>
            ))}
          <Button onClick={() => setRemoving(undefined)}>{l('Cancel', 'Odustani')}</Button>
          <Button onClick={() => remove(removing)}>
            {l('Remove document', 'Ukloni dokument')}
          </Button>
        </AppDialog>
      )}
    </main>
  );
}
