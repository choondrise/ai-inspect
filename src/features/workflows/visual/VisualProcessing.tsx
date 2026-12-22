import { Clarification } from './Clarification';
import { useQuestionPages } from './useQuestionPages';
import { GuidedSidebar } from './GuidedSidebar';
import { useLanguage } from '../../../shared/language';
import { Divider } from './Divider';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CloudUpload, PanelRight, Check, LockKeyhole, LoaderCircle } from 'lucide-react';
import { Button, Segmented } from '../../../shared/ui';
import { AppDialog } from '../AppDialog';
import { VisualActivity, processingDuration } from './VisualActivity';
import { AddDocuments, DocumentTabs } from './DocumentTabs';
import type { RailPreset } from '../../../shared/railSettings';
import type { Scenario } from '../model';
import { Workbook, Paper } from './Documents';
import {
  examples,
  progressQuestion,
  precisionQuestion,
  files,
  uniqueNames,
  workbook,
  type FileName,
  type Picked,
  type Rule,
  type Sheet,
} from './example';
import './visual.css';

type Stage = 'empty' | 'upload' | 'prepare' | 'compose' | 'processing' | 'review';
const schema = z.object({ text: z.string().trim().min(1, 'Describe the change first.') });
function describe(p: Picked) {
  return p.file + ' · ' + p.label;
}
export function VisualProcessing({
  preset,
  entry,
  scenario,
}: {
  preset: RailPreset;
  entry: 'visual' | 'visualBusy' | 'visualReview';
  scenario: Scenario;
}) {
  const start =
    entry === 'visualReview'
      ? 'review'
      : entry === 'visualBusy'
        ? 'processing'
        : scenario === 'empty'
          ? 'empty'
          : 'compose';
  const [stage, setStage] = useState<Stage>(start);
  const [rules, setRules] = useState<Rule[]>(start === 'empty' ? [] : examples);
  const [target, setTarget] = useState<Picked>();
  const [sources, setSources] = useState<Picked[]>([]);
  const [link, setLink] = useState(false);
  const [editing, setEditing] = useState<Rule>();
  const [issue, setIssue] = useState(scenario === 'issue' && entry === 'visual');
  const [file, setFile] = useState<FileName>(start === 'review' ? files[1] : files[0]);
  const [documents, setDocuments] = useState<string[]>(start === 'empty' ? [] : files.slice(0, 2));
  const [pending, setPending] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string>();
  function upload(names: string[]) {
    setAdding(false);
    setPending(uniqueNames(documents, names));
    setProgress(0);
    setStage('upload');
  }
  const [sheet, changeSheet] = useState<Sheet>('Progress');
  const [open, setOpen] = useState(true);
  const [width, setWidth] = useState(330);
  const [version, setVersion] = useState<'original' | 'processed'>('processed');
  const [approved, approve] = useState(false);
  const [saved, save] = useState(false);
  const [progress, setProgress] = useState(0);
  const [multiple, setMultiple] = useState(false);
  const [location, locate] = useState<Picked>();
  const questionRule = issue ? rules.find((rule) => rule.target.file === files[1]) : undefined;
  const hr = useLanguage().locale === 'hr';
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { text: '' } });
  const { reset, watch } = form;
  const calculation = rules.find((rule) => rule.target.file === files[0]);
  const questions = questionRule ? [progressQuestion(questionRule, hr)] : [];
  if (multiple && calculation && questionRule) questions.push(precisionQuestion(calculation, hr));
  const pages = useQuestionPages(questions, form, sources, setSources);
  const { current: question, index, choice, choose, answers, replies } = pages;
  function navigate(next: number) {
    pages.navigate(next);
    setLink(false);
    locate(undefined);
  }
  const review = stage === 'review';
  const working = stage === 'processing';
  const draft = !!target || !!watch('text').trim();
  useEffect(() => {
    if (stage === 'upload') {
      const id = setInterval(() => setProgress((v) => Math.min(v + 10, 100)), 90);
      return () => clearInterval(id);
    }
    return undefined;
  }, [stage]);
  useEffect(() => {
    const next =
      stage === 'upload' && progress === 100
        ? 'prepare'
        : stage === 'prepare'
          ? 'compose'
          : working
            ? 'review'
            : undefined;
    if (!next) return;
    const timer = setTimeout(
      () => {
        setStage(next);
        if (next === 'compose' && pending.length) {
          setDocuments([...documents, ...pending]);
          setFile(pending[0] ?? file);
          changeSheet('Progress');
          setPending([]);
        }
        if (next === 'review') {
          setFile(
            rules.find((r) => !workbook(r.target.file))?.target.file ??
              rules[0]?.target.file ??
              file,
          );
          setOpen(true);
          changeSheet('Progress');
        }
      },
      working ? processingDuration : stage === 'prepare' ? 650 : 150,
    );
    return () => clearTimeout(timer);
  }, [stage, progress, working, pending, documents, file, rules]);
  function clear() {
    pages.reset();
    setMultiple(false);
    locate(undefined);
    setTarget(undefined);
    setSources([]);
    setEditing(undefined);
    setLink(false);
    reset({ text: '' });
  }
  function select(p: Picked) {
    if (questionRule) locate(p);
    if (link) {
      setSources([...sources, p]);
      setLink(false);
    } else if (!questionRule) setTarget(p);
    setOpen(true);
  }
  function focusRule(rule: Rule) {
    setEditing(rule);
    setTarget(rule.target);
    setSources(rule.sources);
    showLocation(rule.target);
    reset({ text: rule.text });
    setLink(false);
  }
  function showLocation(pick: Picked) {
    if (questionRule) locate(pick);
    setFile(pick.file);
    changeSheet(pick.sheet ?? 'Progress');
    requestAnimationFrame(() =>
      document
        .querySelector('.vp [data-picked=true], .vp-book td [aria-pressed=true]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' }),
    );
  }
  function answer() {
    if (answers.some((value) => !value)) return;
    setRules(
      rules.map((item) => {
        const response = answers[questions.findIndex((q) => q.instruction === item)];
        return response ? { ...item, ...response } : item;
      }),
    );
    setIssue(false);
    clear();
  }
  function saveRule(text: string) {
    if (!target) return;
    const next = { target, sources, text };
    setRules(editing ? rules.map((r) => (r === editing ? next : r)) : [...rules, next]);
    clear();
  }
  function deleteRule(r: Rule) {
    setRules(rules.filter((v) => v !== r));
    if (editing === r) clear();
  }
  function process() {
    approve(false);
    save(false);
    setVersion('processed');
    setStage('processing');
  }
  const docProps = {
    file,
    sheet,
    changeSheet,
    active: review ? undefined : questionRule ? location : link ? undefined : target,
    assigned: review && version === 'original' ? [] : rules.map((r) => r.target),
    review,
    processed:
      review &&
      version === 'processed' &&
      rules.some(
        ({ target: t }) =>
          t.file === file &&
          (workbook(file) ? t.sheet === 'Progress' && t.endY === 9 && t.endX === 4 : t.y === 3),
      ),
    select,
  };
  const addDialog = adding && <AddDocuments close={() => setAdding(false)} upload={upload} />;
  const affected = rules.filter((r) => [r.target, ...r.sources].some((p) => p.file === removing));
  const loseDraft =
    Object.values(replies).some((saved) =>
      saved?.sources.some((source) => source.file === removing),
    ) ||
    target?.file === removing ||
    sources.some((s) => s.file === removing) ||
    !!(editing && affected.includes(editing)) ||
    (documents.length === 1 && draft);
  function remove(name: string) {
    const rest = documents.filter((f) => f !== name);
    setDocuments(rest);
    if (file === name) {
      setFile(rest[0] ?? files[0]);
      changeSheet('Progress');
    }
    setRules(rules.filter((r) => !affected.includes(r)));
    if (loseDraft || !rest.length) clear();
    if (name === files[0] || name === files[1]) {
      if (questionRule) clear();
      setIssue(false);
    }
    setRemoving(undefined);
    if (!rest.length) setStage('empty');
  }
  if (working) return <VisualActivity preset={preset} cancel={() => setStage('compose')} />;
  if (stage === 'empty')
    return (
      <section className="vp vp-center">
        <CloudUpload size={44} />
        <h1>Visual processing</h1>
        <p>Choose Word and Excel files, select what should change and describe the result.</p>
        <Button tone="primary" onClick={() => setAdding(true)}>
          Add documents
        </Button>
        <Button onClick={() => upload(files.slice(0, 2))}>Upload example documents</Button>
        <small>Progress.xlsx · Report.docx · Simulated upload</small>
        {addDialog}
      </section>
    );
  if (stage === 'upload' || stage === 'prepare')
    return (
      <section className="vp vp-center">
        <LoaderCircle className="spinner" size={34} />
        <h1 role="status">
          {stage === 'upload' ? 'Uploading files · ' + progress + '%' : 'Preparing documents'}
        </h1>
        {stage === 'upload' && <progress value={progress} max="100" />}
        <p>{pending.join(' · ')}</p>
        <small>Simulated upload · Sample data only</small>
        <Button
          onClick={() => {
            setPending([]);
            setStage(documents.length ? 'compose' : 'empty');
          }}
        >
          Cancel
        </Button>
      </section>
    );
  return (
    <section className="vp">
      <div className="vp-top">
        <h1>{review ? 'Verify documents' : 'Visual processing'}</h1>
        {review ? (
          <Segmented
            label="File version"
            value={version}
            options={[
              { value: 'original', label: 'Original' },
              { value: 'processed', label: 'Processed' },
            ]}
            onChange={setVersion}
          />
        ) : (
          <small>
            <LockKeyhole size={14} /> Read only
          </small>
        )}
        <Button
          aria-expanded={open}
          aria-label="Toggle instruction panel"
          onClick={() => setOpen(!open)}
        >
          <PanelRight size={17} />
        </Button>
      </div>
      <div className="vp-body">
        <div className="vp-view">
          {addDialog}
          {removing && (
            <AppDialog
              label="vp-remove"
              className="vp-dialog"
              onClose={() => setRemoving(undefined)}
            >
              <h2 id="vp-remove">Remove {removing}?</h2>
              <p>This clears the document from this preview only.</p>
              {affected.length > 0 && (
                <>
                  <strong>These instructions will also be removed</strong>
                  <ul>
                    {affected.map((r, i) => (
                      <li key={i}>{r.text}</li>
                    ))}
                  </ul>
                </>
              )}
              {loseDraft && <p>The current instruction draft will be discarded.</p>}
              <Button onClick={() => setRemoving(undefined)}>Cancel</Button>
              <Button tone="primary" onClick={() => remove(removing)}>
                Remove document
              </Button>
            </AppDialog>
          )}
          <DocumentTabs
            documents={documents}
            file={file}
            review={review}
            choose={setFile}
            add={() => setAdding(true)}
            remove={setRemoving}
          />
          {workbook(file) ? (
            <Workbook key={file} {...docProps} />
          ) : (
            <Paper key={file} {...docProps} />
          )}
          <div className="vp-hint">
            {review
              ? 'Example output · Green marks show changes in the processed copy.'
              : link
                ? 'Select a source in any document.'
                : workbook(file)
                  ? 'Drag or Shift-click for a range. Select a header for a row or column.'
                  : 'Click a field or drag across text within a paragraph.'}
          </div>
        </div>
        {open && (
          <>
            <Divider width={width} setWidth={setWidth} />{' '}
            <aside style={{ width }} aria-label="Instructions">
              {review ? (
                <>
                  <div className="vp-stack">
                    <h2>Review changes</h2>
                    <p>
                      These fixed examples show how results will look. Custom instructions are
                      simulated.
                    </p>
                    {rules.map(({ target: t }, i) => (
                      <Button
                        key={i}
                        onClick={() => {
                          setFile(t.file);
                          changeSheet(t.sheet ?? 'Progress');
                        }}
                      >
                        {describe(t)}
                      </Button>
                    ))}
                    <Button
                      onClick={() => {
                        approve(false);
                        save(false);
                        setStage('compose');
                      }}
                    >
                      Request corrections
                    </Button>
                    {saved && <p role="status">Download simulated. No files written.</p>}
                  </div>
                  <div className="vp-actions">
                    {approved ? (
                      <strong>
                        <Check size={16} /> Approved
                      </strong>
                    ) : (
                      <Button onClick={() => approve(true)} disabled={version === 'original'}>
                        Approve results
                      </Button>
                    )}
                    <Button
                      tone="primary"
                      disabled={!approved || version === 'original'}
                      onClick={() => save(true)}
                    >
                      Download results
                    </Button>
                  </div>
                </>
              ) : question ? (
                <Clarification
                  question={question}
                  index={index}
                  count={questions.length}
                  completed={pages.completed}
                  navigate={navigate}
                  previewMore={!multiple && calculation ? () => setMultiple(true) : undefined}
                  choice={choice}
                  choose={(next) => {
                    choose(next);
                    setLink(false);
                  }}
                  active={
                    location?.file === file && (!location.sheet || location.sheet === sheet)
                      ? location
                      : undefined
                  }
                  show={showLocation}
                  form={form}
                  sources={sources}
                  remove={(i) => setSources(sources.filter((_, j) => i !== j))}
                  picking={link}
                  toggle={() => setLink(!link)}
                  answer={answer}
                />
              ) : (
                <GuidedSidebar
                  form={form}
                  target={target}
                  sources={sources}
                  rules={rules}
                  editing={editing}
                  link={link}
                  draft={draft}
                  clear={clear}
                  save={saveRule}
                  edit={focusRule}
                  discard={deleteRule}
                  toggle={() => setLink(!link)}
                  remove={(i) => setSources(sources.filter((_, j) => i !== j))}
                  start={process}
                />
              )}
            </aside>
          </>
        )}
      </div>
    </section>
  );
}
