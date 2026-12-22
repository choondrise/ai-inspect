import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useVisualTransfers } from './useVisualTransfers';
import { Stop } from '../features/workflows/visual/Transfer';
import { ResultFile } from '../features/workflows/visual/ResultFiles';
import { ResultsSidebar } from '../features/workflows/visual/ResultsSidebar';
import { CloudUpload, PanelRight, Plus } from 'lucide-react';
import { Button, Segmented } from '../shared/ui';
import { useLanguage } from '../shared/language';
import { AppDialog } from '../features/workflows/AppDialog';
import { DocumentTabs } from '../features/workflows/visual/DocumentTabs';
import { Divider } from '../features/workflows/visual/Divider';
import type { Picked, Rule } from '../features/workflows/visual/selection';
import { GuidedSidebar } from '../features/workflows/visual/GuidedSidebar';
import { Clarification } from '../features/workflows/visual/Clarification';
import { useQuestionPages } from '../features/workflows/visual/useQuestionPages';
import { liveQuestions } from './visualQuestions';
import { visualAnswers, originalFor, readBatch, visualMessage, type Doc } from './visualPlan';
import { ZoomControls, usePreviewZoom } from './PreviewNavigation';
import type { ViewerPosition } from './viewerPosition';
import type { VisualFailure } from './contract';
import { ViewerCache } from './ViewerCache';
import { UploadFailures } from './UploadFailures';
import { Feedback } from './Results';
import { LiveActivity } from './LiveActivity';
import type { Task } from './useOperation';
import { message, type Execution } from './workflow';
import '../features/workflows/visual/visual.css';

function release(files: string[]) {
  void window.inspect
    .workflow({ operation: { kind: 'visualDiscard', files } })
    .catch(() => undefined);
}
type Result = { execution: Execution; docs: Doc[] };
export function LiveVisual({
  task,
  signIn,
  newSession,
}: {
  task: Task;
  signIn: ReactNode;
  newSession: () => void;
}) {
  const hr = useLanguage().locale === 'hr';
  const l = (en: string, local: string) => (hr ? local : en);
  const [inputs, setInputs] = useState<Doc[]>([]);
  const [positions] = useState(() => new WeakMap<Doc, ViewerPosition>());
  const [failures, setFailures] = useState<VisualFailure[]>([]);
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
  const [width, setWidth] = useState(375);
  const [confirmNew, setConfirmNew] = useState(false);
  const [removing, setRemoving] = useState<Doc>();
  const [problem, setProblem] = useState('');
  const form = useForm({ resolver: zodResolver(message), defaultValues: { text: '' } });
  const { reset, watch } = form;
  const questions = liveQuestions(question, rules, hr, inputs);
  const pages = useQuestionPages(questions, form, sources, setSources);
  const [retry, setRetry] = useState<string>();
  const sequence = useRef(0);
  const [jump, setJump] = useState<{ target: Picked; sequence: number }>();
  const [location, locate] = useState<Picked>();
  const draft = !!target || !!watch('text').trim();
  const docs = result && !original ? result.docs : inputs;
  const doc = docs.find((d) => d.name === current) ?? docs[0];
  const magnification = usePreviewZoom(doc);
  const issue = l(
    'Cannot preview these files. Choose supported, unencrypted DOCX, XLS, XLSM or XLSX documents within the preview limits.',
    'Pregled nije moguć. Odaberite podržane nešifrirane DOCX, XLS, XLSM ili XLSX dokumente unutar ograničenja.',
  );
  function go(name: string, nextSheet = '', row = 0) {
    setJump(undefined);
    locate(undefined);
    choose(name);
    setSheet(nextSheet);
    move(row);
  }
  function show(p: Picked) {
    go(p.file, p.sheet, p.y);
    locate(p);
    setJump({ target: p, sequence: ++sequence.current });
  }
  function clear() {
    pages.reset();
    setRetry(undefined);
    locate(undefined);
    setJump(undefined);
    setTarget(undefined);
    setSources([]);
    setEditing(undefined);
    setLink(false);
    reset({ text: '' });
    setProblem('');
  }
  const transfers = useVisualTransfers(task, pick, result?.execution.id, result?.docs ?? []);
  const uploading = task.kind === 'visualPick';
  function pick() {
    transfers.reset();
    setOpen(true);
    setProblem('');
    task.run({ kind: 'visualPick' }, (reply) => {
      if (reply.visualFailures || reply.visualFiles?.length)
        setFailures(reply.visualFailures ?? []);
      const files = reply.visualFiles;
      if (!files?.length) return;
      try {
        const batch = readBatch(files, inputs);
        retained.current = [...retained.current, ...batch.map((d) => d.id)];
        setInputs([...inputs, ...batch]);
        transfers.uploaded(reply);
        go(batch[0]!.name);
      } catch {
        release(files.map((f) => f.id));
        setProblem(issue);
      }
    });
  }
  function remove(d: Doc) {
    transfers.reset();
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
    show(r.target);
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
        ...(question?.question ? { parent: question.id, questionId: question.question } : {}),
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
          transfers.clear();
          setResult({ execution: reply.execution, docs: batch });
          approve(false);
          showOriginal(false);
          go(batch[0]!.name);
        } catch {
          release([]);
          setProblem(issue);
        }
      },
      (failure) => {
        if (question && failure?.retryClarification) {
          setRetry(prompt);
          return;
        }
        if (question) {
          setQuestion(undefined);
          clear();
        }
      },
    );
  }
  function sendAnswers() {
    const answers = pages.answers.flatMap((item) => (item ? [item] : []));
    if (!answers.length || answers.length !== questions.length) return;
    try {
      process(visualAnswers(inputs, answers, !question?.questions?.length));
    } catch {
      setProblem(l('Reselect the document fields.', 'Ponovno odaberite polja.'));
    }
  }
  function correct() {
    transfers.clear();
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
      {!!failures.length && !result && !question && (
        <UploadFailures files={failures} retry={pick} dismiss={() => setFailures([])} />
      )}
      {problem && <p role="alert">{problem}</p>}
      {!uploading && <Feedback task={task} />}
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
  const downloading = task.kind === 'download';
  const newLabel = l('New visual processing', 'Nova vizualna obrada');
  if (!doc)
    return (
      <main className="vp vp-center">
        <CloudUpload size={44} />
        <h1>{title}</h1>
        <p>
          {l(
            'Select one or more Word and Excel files together. They upload to your server for read-only preview. Processing starts when you choose Start processing.',
            'Odaberite jednu ili više Word i Excel datoteka. Šaljete ih na poslužitelj za pregled bez uređivanja. Obradu pokrećete zasebno.',
          )}
        </p>
        <Button tone="primary" disabled={task.pending} onClick={pick}>
          {l('Add documents', 'Dodaj dokumente')}
        </Button>
        {transfers.card}
        {feedback}
      </main>
    );
  const file = doc.name;
  const source = result && !original ? originalFor(doc, inputs, rules) : undefined;
  return (
    <main className="vp" inert={task.pending && !downloading && !uploading}>
      <div className="vp-top" inert={downloading || uploading}>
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
        <Button onClick={() => setConfirmNew(true)}>
          <Plus size={16} aria-hidden="true" />
          {newLabel}
        </Button>
        <Button
          aria-expanded={open}
          aria-label={l('Toggle instruction panel', 'Prikaži ili sakrij upute')}
          onClick={() => setOpen(!open)}
        >
          <PanelRight size={17} />
        </Button>
      </div>
      <div className="vp-body">
        <div className="vp-view" inert={uploading}>
          <DocumentTabs
            aliases={result && !original ? transfers.aliases : {}}
            documents={docs.map((d) => d.name)}
            file={file}
            review={!!result || !!question}
            choose={(name) => go(name)}
            add={pick}
            remove={(name) => setRemoving(inputs.find((d) => d.name === name))}
          />
          <ViewerCache
            docs={result?.docs ?? inputs}
            originals={inputs}
            positions={positions}
            canWarm={!task.pending}
            {...magnification}
            {...(result && !original ? { onDisplayed: reportDisplay } : {})}
            doc={doc}
            sheet={sheet}
            changeSheet={(s) => go(file, s)}
            offset={offset}
            move={move}
            original={source}
            {...(jump ? { jump } : {})}
            review={!!result || (!!question && !link)}
            processed={!!result && !original}
            active={link || result ? undefined : question ? location : target}
            assigned={result ? [] : rules.map((r) => r.target)}
            select={(p) => {
              if (link) {
                setSources([...sources, p]);
                setLink(false);
              } else if (!question) setTarget(p);
              setOpen(true);
            }}
          />
          <div className="vp-hint visual-tools">
            <span>
              {link
                ? l('Select a source in any document.', 'Odaberite izvor u bilo kojem dokumentu.')
                : l(
                    'Ctrl + scroll to zoom · Middle-drag to pan',
                    'Ctrl + kotačić za zumiranje · Povucite srednjom tipkom za pomicanje',
                  )}
            </span>
            <ZoomControls {...magnification} />
          </div>
        </div>
        {open && (
          <>
            <Divider width={width} setWidth={setWidth} />
            <aside style={{ width }} aria-label={l('Instructions', 'Upute')}>
              {transfers.card}
              {result ? (
                <ResultsSidebar
                  feedback={!downloading && feedback}
                  saved={
                    <details>
                      <summary>{l('Processing summary', 'Sažetak obrade')}</summary>
                      <p>{result.execution.summary}</p>{' '}
                      {source && (
                        <small>
                          {l('Compare with the original file ', 'Usporedite s izvornikom ')}
                          {source.name}
                        </small>
                      )}
                    </details>
                  }
                  approved={approved}
                  disabled={original || !reviewed}
                  correct={correct}
                  approve={() =>
                    task.run({ kind: 'visualApprove', id: result.execution.id }, () =>
                      approve(true),
                    )
                  }
                  download={() => transfers.download()}
                  stop={downloading && <Stop stop={transfers.stop} />}
                >
                  {!reviewed && (
                    <small>
                      {l(
                        'Open each result to enable approval.',
                        'Otvorite svaki rezultat za odobrenje.',
                      )}
                    </small>
                  )}
                  {result.docs.map((d, index) => {
                    const input = originalFor(d, inputs, rules);
                    const label = rules
                      .filter((r) => r.target.file === input?.name)
                      .map((r) => r.target.label)
                      .join(' · ');
                    return (
                      <ResultFile
                        key={d.id}
                        name={transfers.aliases[d.name] ?? d.name}
                        label={label || input?.name || l('Processed copy', 'Obrađena kopija')}
                        selected={!original && doc.id === d.id}
                        open={() => {
                          showOriginal(false);
                          go(d.name);
                        }}
                        rename={(name) => transfers.rename(index, name)}
                        download={() => transfers.download(index)}
                        busy={task.pending}
                        disabled={!approved || original || !reviewed}
                      />
                    );
                  })}
                </ResultsSidebar>
              ) : retry ? (
                <div className="vp-stack">
                  {feedback}
                  <p>
                    {l(
                      'The connection was interrupted. Retry with the same answers.',
                      'Veza je prekinuta. Pokušajte ponovno s istim odgovorima.',
                    )}
                  </p>
                  <Button tone="primary" onClick={() => process(retry)}>
                    {l('Retry answers', 'Ponovno pošalji odgovore')}
                  </Button>
                  <Button onClick={correct}>{l('Back to instructions', 'Natrag na upute')}</Button>
                </div>
              ) : pages.current ? (
                <Clarification
                  feedback={feedback}
                  discard={correct}
                  question={pages.current}
                  index={pages.index}
                  count={questions.length}
                  completed={pages.completed}
                  previewMore={undefined}
                  navigate={(next) => {
                    pages.navigate(next);
                    setLink(false);
                    locate(undefined);
                    setJump(undefined);
                  }}
                  choice={pages.choice}
                  choose={(next) => {
                    pages.choose(next);
                    setLink(false);
                  }}
                  active={location}
                  show={show}
                  form={form}
                  sources={sources}
                  remove={(i) => setSources(sources.filter((_, j) => i !== j))}
                  picking={link}
                  toggle={() => setLink(!link)}
                  answer={sendAnswers}
                />
              ) : (
                <div style={{ display: 'contents' }} inert={uploading}>
                  <GuidedSidebar
                    feedback={feedback}
                    form={form}
                    target={target}
                    sources={sources}
                    rules={rules}
                    editing={editing}
                    link={link}
                    draft={draft}
                    clear={clear}
                    edit={edit}
                    start={() => process()}
                    toggle={() => setLink(!link)}
                    remove={(i) => setSources(sources.filter((_, j) => i !== j))}
                    discard={(r) => {
                      setRules(rules.filter((v) => v !== r));
                      if (editing === r) clear();
                    }}
                    save={(text) => {
                      if (!target || link) return;
                      const rule = { target, sources, text };
                      setRules(
                        editing ? rules.map((r) => (r === editing ? rule : r)) : [...rules, rule],
                      );
                      clear();
                    }}
                  />
                </div>
              )}
            </aside>
          </>
        )}
      </div>
      {confirmNew && (
        <AppDialog label="new-visual" className="vp-dialog" onClose={() => setConfirmNew(false)}>
          <h2 id="new-visual">
            {l('Start new visual processing?', 'Pokrenuti novu vizualnu obradu?')}
          </h2>
          <p>
            {l(
              'This clears the current documents, instructions and results from this session. Files saved to your computer stay unchanged.',
              'Dokumenti, upute i rezultati uklonit će se iz ove sesije. Datoteke spremljene na računalu ostaju nepromijenjene.',
            )}
          </p>
          <Button onClick={() => setConfirmNew(false)}>{l('Cancel', 'Odustani')}</Button>
          <Button tone="primary" onClick={newSession}>
            {l('Start new', 'Pokreni novu')}
          </Button>
        </AppDialog>
      )}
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
