import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  CircleAlert,
  FileText,
  FlaskConical,
  FolderOpen,
  Layers3,
  LoaderCircle,
  RefreshCw,
  Search,
  Sparkles,
  Square,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { BrandLogo } from '../../shared/BrandLogo';
import { Button } from '../../shared/ui';
import {
  Chat,
  Trial,
  type Attachment,
  type Message,
  type ReplyFiles,
  type Turn,
} from './Authoring';
import { FileTypeIcon } from './FileTypeIcon';
import {
  exampleSetup,
  outputFormats,
  refreshedWorkflow,
  trialChecks,
  workflows,
  type Layouts,
  type Scenario,
  type Screen,
  type Setup,
  type Workflow,
} from './model';
import { RunSetup, type InputPreference } from './RunSetup';
import { SaveFileFallback, useSaveFile } from './SaveFile';
import { createDemoArchive, createDemoFile, demoOutput } from './simulated-documents';
import { TrialSetup, type TrialConfiguration } from './TrialSetup';

type RunState = 'idle' | 'running' | 'ready' | 'failed' | 'stopped';
type RefreshState = 'idle' | 'refreshing' | 'updated' | 'current';
type TrialState =
  | {
      stage: 'published';
      configuration: TrialConfiguration;
      files: ReplyFiles;
      checkTables: boolean;
    }
  | { stage: 'unprepared'; configuration?: never }
  | { stage: 'preparing'; configuration?: never }
  | { stage: 'setup'; configuration?: TrialConfiguration }
  | {
      stage: 'generating' | 'checking' | 'review';
      configuration: TrialConfiguration;
    };

const authoringSteps = ['Authoring', 'Trial setup', 'Review trial', 'Publish'] as const;

function AuthoringProgress({ current }: { current: (typeof authoringSteps)[number] }) {
  const active = authoringSteps.indexOf(current);
  return (
    <ol className="authoring-progress" aria-label="Workflow creation progress">
      {authoringSteps.map((step, index) => (
        <li
          key={step}
          aria-current={index === active ? 'step' : undefined}
          aria-disabled={index > active || undefined}
        >
          <span className="progress-dot" aria-hidden="true">
            {index < active && <Check size={12} strokeWidth={3} />}
          </span>
          {index < active && <span className="sr-only">Completed </span>}
          {step === 'Publish' && index === active ? 'Published' : step}
        </li>
      ))}
    </ol>
  );
}

const exampleReply: ReplyFiles = {
  date: exampleSetup.date,
  kinds: ['inspection-report', 'follow-up-summary'],
};
const batchReply: ReplyFiles = {
  date: exampleSetup.date,
  kinds: [...Array.from({ length: 47 }, () => 'batch-extract' as const), 'inspection-report'],
};

const starterMessages: Message[] = [
  {
    role: 'You',
    text: 'Build a weekly inspection report from the progress workbook and the previous Word report.',
  },
  {
    role: 'Assistant',
    text: 'I’ll match rows by item number, update the progress fields, and keep the template images. Missing or duplicate item numbers will stop the run.',
    files: { date: exampleSetup.date, kinds: ['inspection-report'] },
  },
];

function Catalog({
  list,
  tiles,
  query,
  onSearch,
  onSelect,
  onAuthor,
  refreshState,
  onRefresh,
}: {
  list: Workflow[];
  tiles: boolean;
  query: string;
  onSearch: (value: string) => void;
  onSelect: (workflow: Workflow) => void;
  onAuthor: () => void;
  refreshState: RefreshState;
  onRefresh: () => void;
}) {
  const shown = list.filter((workflow) =>
    `${workflow.name} ${workflow.description} ${workflow.source}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <div className="app-heading">
        <div>
          <h2>Workflows</h2>
        </div>
      </div>
      <div className="catalog-tools">
        <label className="search">
          <Search size={17} />
          <span className="sr-only">Search workflows</span>
          <input
            type="search"
            placeholder="Search workflows"
            value={query}
            onChange={(event) => onSearch(event.target.value)}
          />
        </label>
        <div className="catalog-actions">
          <span className="hint catalog-count">
            {shown.length} {shown.length === 1 ? 'workflow' : 'workflows'}
          </span>
          <Button
            className="button-icon"
            aria-label="Refresh workflows"
            title="Refresh workflows"
            onClick={onRefresh}
            disabled={refreshState === 'refreshing'}
          >
            <RefreshCw
              className={refreshState === 'refreshing' ? 'spinner' : undefined}
              size={16}
              aria-hidden="true"
            />
          </Button>
          <Button onClick={onAuthor}>
            <Sparkles size={16} /> New workflow
          </Button>
        </div>
      </div>
      {refreshState !== 'idle' && (
        <p className="catalog-refresh hint" role="status">
          {refreshState === 'refreshing'
            ? 'Refreshing workflows…'
            : refreshState === 'updated'
              ? '1 new workflow added.'
              : 'Workflows are up to date.'}
        </p>
      )}
      <div className={`catalog ${tiles ? 'catalog-tiles' : ''}`}>
        {shown.map((workflow) => (
          <article className="workflow" key={workflow.id}>
            <span className="workflow-icon">
              {workflow.type === 'report' ? <FileText size={22} /> : <Layers3 size={21} />}
            </span>
            <div className="workflow-description">
              <div className="workflow-name">
                <h3>{workflow.name}</h3>
                <span className="tag">{workflow.source}</span>
              </div>
              <p>{workflow.description}</p>
              <small>
                {workflow.inputs} <ArrowRight size={12} />{' '}
                {workflow.outputs.length > 3
                  ? `${workflow.outputs.length} outputs`
                  : workflow.outputs.map((kind) => outputFormats[kind]).join(' + ')}{' '}
                <span>·</span> v{workflow.version}
              </small>
            </div>
            <Button aria-label={`Run ${workflow.name}`} onClick={() => onSelect(workflow)}>
              Run <ChevronRight size={15} />
            </Button>
          </article>
        ))}
        {shown.length === 0 && (
          <div className="empty">
            <FolderOpen size={24} />
            <h3>{query ? 'No matching workflows' : 'No workflows yet'}</h3>
            <p>
              {query ? 'Try a different search.' : 'Create a workflow to add it to the catalog.'}
            </p>
            {query && <Button onClick={() => onSearch('')}>Clear search</Button>}
          </div>
        )}
      </div>
    </>
  );
}

export function Workspace({
  screen,
  layouts,
  scenario,
  onNavigate,
}: {
  screen: Screen;
  layouts: Layouts;
  scenario: Scenario;
  onNavigate: (screen: Screen) => void;
}) {
  const [selected, setSelected] = useState<Workflow>(workflows[0]!);
  const [runWorkflow, setRunWorkflow] = useState(selected);
  const [catalog, setCatalog] = useState(scenario === 'empty' ? [] : workflows);
  const [query, setQuery] = useState('');
  const [refreshState, setRefreshState] = useState<RefreshState>('idle');
  const [run, setRun] = useState<RunState>(
    scenario === 'issue' ? 'failed' : scenario === 'empty' ? 'idle' : 'ready',
  );
  const [setup, setSetup] = useState(exampleSetup);
  const [submitted, setSubmitted] = useState<Setup | null>(null);
  const [inputPreferences, setInputPreferences] = useState<
    Partial<Record<string, InputPreference>>
  >({});
  const {
    download,
    closeDownload,
    status: saveStatus,
    error: saveError,
    saving,
    save,
    clearSaveStatus,
  } = useSaveFile();
  const [forceError, setForceError] = useState(scenario === 'issue');
  const [messages, setMessages] = useState(scenario === 'empty' ? [] : starterMessages);
  const [draftMessage, setDraftMessage] = useState('');
  const [chatSession, setChatSession] = useState(0);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [turn, setTurn] = useState<Turn>('idle');
  const [checkTables, setCheckTables] = useState(true);
  const [failedTrial, setFailedTrial] = useState(scenario === 'issue');
  const [inlineTrial, setInlineTrial] = useState(false);
  const [trialReady, setTrialReady] = useState(scenario !== 'empty');
  const [trial, setTrial] = useState<TrialState>({ stage: 'unprepared' });
  const preparing = trial.stage === 'preparing';
  const trialBusy = preparing || trial.stage === 'generating' || trial.stage === 'checking';
  const published = trial.stage === 'published';
  const runTimer = useRef<number | undefined>(undefined);
  const turnTimer = useRef<number | undefined>(undefined);
  const trialTimer = useRef<number | undefined>(undefined);
  const refreshTimer = useRef<number | undefined>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(
    () => () => {
      window.clearTimeout(runTimer.current);
      window.clearTimeout(turnTimer.current);
      window.clearTimeout(trialTimer.current);
      window.clearTimeout(refreshTimer.current);
    },
    [],
  );

  function refreshCatalog() {
    const alreadyAvailable = catalog.some((workflow) => workflow.id === refreshedWorkflow.id);
    setRefreshState('refreshing');
    refreshTimer.current = window.setTimeout(() => {
      if (!alreadyAvailable) setCatalog((current) => [...current, refreshedWorkflow]);
      setRefreshState(alreadyAvailable ? 'current' : 'updated');
    }, 350);
  }

  function startRun(values: Setup) {
    window.clearTimeout(runTimer.current);
    setRunWorkflow(selected);
    setSetup(values);
    setSubmitted(values);
    setRun('running');
    clearSaveStatus();
    navigate('result');
    runTimer.current = window.setTimeout(() => {
      setRun(forceError ? 'failed' : 'ready');
      setForceError(false);
    }, 900);
  }

  function openTrial() {
    if (trial.stage === 'unprepared') {
      setTrial({ stage: 'preparing' });
      trialTimer.current = window.setTimeout(() => setTrial({ stage: 'setup' }), 2200);
    }
    if (screen === 'chat' && layouts.author === 'side') setInlineTrial(true);
    else navigate('trial');
  }

  function cancelPreparation() {
    window.clearTimeout(trialTimer.current);
    setTrial({ stage: 'unprepared' });
    closeTrialSetup();
  }

  function send(text: string) {
    if (trialBusy || turn === 'running') return;
    const skipTables =
      /(?:skip|ignore|remove|omit|don't check).*table (?:structure|formatting)/i.test(text);
    const restoreTables = /(?:include|restore|check).*table structure/i.test(text);
    const files =
      skipTables || restoreTables
        ? assistantFiles
        : /\bbatch\b/i.test(text)
          ? batchReply
          : exampleReply;
    setInlineTrial(false);
    setTrialReady(false);
    setTrial({ stage: 'unprepared' });
    setMessages((current) => [...current, { role: 'You', text, attachments }]);
    setAttachments([]);
    setDraftMessage('');
    setTurn('running');
    turnTimer.current = window.setTimeout(() => {
      setMessages((current) => [
        ...current,
        {
          role: 'Assistant',
          text: skipTables
            ? 'I’ll skip the table structure check. Set up a trial to review the updated checks.'
            : restoreTables
              ? 'I’ll include the table structure check.'
              : 'I’ve updated the draft workflow. You can review the example output or choose your own reference in trial setup.',
          files,
        },
      ]);
      if (skipTables || restoreTables) setCheckTables(!skipTables);
      setFailedTrial(false);
      setTrialReady(true);
      setTurn('idle');
    }, 2000);
  }

  function publish(override: boolean) {
    if (trial.stage !== 'review' || (failedTrial && !override)) return;
    setCatalog((current) => {
      const previous = current.find((workflow) => workflow.id === 'progress-review');
      const updated: Workflow = {
        id: 'progress-review',
        name: 'Progress review report',
        description: 'Apply the approved progress updates to a Word template.',
        source: 'Published',
        version: previous ? String(Number.parseInt(previous.version, 10) + 1) + '.0' : '1.0',
        type: 'report',
        inputs: 'Excel + Word',
        inputRoles: ['workbook', 'template'],
        outputs: assistantFiles.kinds,
      };
      return previous
        ? current.map((workflow) => (workflow.id === updated.id ? updated : workflow))
        : [...current, updated];
    });
    setQuery('');
    setCheckTables(true);
    setTrial({ ...trial, stage: 'published', files: assistantFiles, checkTables });
    setMessages([]);
    setAttachments([]);
    setDraftMessage('');
    setTrialReady(false);
    setChatSession((session) => session + 1);
    clearSaveStatus();
  }

  function startTrial(configuration: TrialConfiguration) {
    window.clearTimeout(trialTimer.current);
    setTrial({ stage: 'generating', configuration });
    if (screen === 'trial') window.requestAnimationFrame(() => heading.current?.focus());
    trialTimer.current = window.setTimeout(() => {
      setTrial({ stage: 'checking', configuration });
      trialTimer.current = window.setTimeout(() => {
        setTrial({ stage: 'review', configuration });
      }, 1200);
    }, 1400);
  }

  function returnToTrialSetup() {
    if (trial.configuration) {
      window.clearTimeout(trialTimer.current);
      setTrial({ stage: 'setup', configuration: trial.configuration });
      if (screen === 'trial') window.requestAnimationFrame(() => heading.current?.focus());
    }
  }

  function closeTrialSetup() {
    if (screen === 'chat') setInlineTrial(false);
    else navigate('chat');
  }

  function viewPublishedCatalog() {
    setTrial({ stage: 'unprepared' });
    setInlineTrial(false);
    navigate('catalog');
  }

  const latestAssistant = messages.filter((message) => message.role === 'Assistant').at(-1);
  const assistantFiles = published ? trial.files : (latestAssistant?.files ?? exampleReply);
  const assistantOutputs = assistantFiles.kinds.map((kind, index) =>
    demoOutput(kind, assistantFiles.date, index),
  );
  function saveOutputs(source: 'examples' | 'trial') {
    const isTrial = source === 'trial';
    const files = isTrial
      ? assistantFiles.kinds.map((kind, index) =>
          demoOutput(kind, assistantFiles.date, index, true),
        )
      : assistantOutputs;
    const single = files.length === 1 ? files[0] : undefined;
    const prefix = isTrial ? 'Trial outputs' : 'Assistant files';
    void save(
      single
        ? {
            name: isTrial ? 'Trial - ' + single.name : single.name,
            create: () => createDemoFile(single),
          }
        : {
            name: prefix + ' - ' + assistantFiles.date + '.zip',
            create: () => createDemoArchive(files),
          },
    );
  }

  function refineChecks() {
    setInlineTrial(false);
    setDraftMessage(
      draftMessage ||
        (trial.stage === 'review' && failedTrial
          ? 'The progress value differs from the reference. Please check the source mapping.'
          : 'Please change the automatic checks so that '),
    );
    setChatSession((session) => session + 1);
    navigate('chat');
  }

  const checks = trialChecks(failedTrial, published ? trial.checkTables : checkTables);
  const trialPanel =
    trial.stage === 'unprepared' ? (
      <div className="result-state">
        <h3>Prepare a trial</h3>
        <p>Prepare the automation and checks for this draft.</p>
        <Button tone="primary" onClick={openTrial}>
          Set up trial
        </Button>
      </div>
    ) : preparing ? (
      <div className="result-state">
        <LoaderCircle className="spinner" size={27} aria-hidden="true" />
        <h3 role="status">Preparing workflow and checks…</h3>
        <p>You can keep using the app while the assistant prepares the trial.</p>
        <Button onClick={cancelPreparation}>Cancel preparation</Button>
      </div>
    ) : trial.stage === 'setup' ? (
      <TrialSetup
        checks={checks}
        initial={trial.configuration}
        outputNames={assistantOutputs.map((output) => output.name)}
        onSaveExamples={() => saveOutputs('examples')}
        onRefine={refineChecks}
        saving={saving}
        onRun={startTrial}
        onReturn={closeTrialSetup}
      />
    ) : trialBusy ? (
      <section className="trial-layout" aria-label="Trial progress">
        <div className="result-state" role="status">
          <LoaderCircle className="spinner" size={27} aria-hidden="true" />
          <h3>
            {trial.stage === 'generating' ? 'Generating outputs…' : 'Checking against references…'}
          </h3>
          <p>
            {trial.stage === 'generating'
              ? 'Running the draft workflow with your test files.'
              : 'Comparing the generated files with your selected references.'}
          </p>
        </div>
        <div className="form-actions">
          <Button onClick={returnToTrialSetup}>Cancel trial</Button>
        </div>
      </section>
    ) : (
      <Trial
        configuration={trial.configuration}
        checks={checks}
        published={published}
        onPublish={publish}
        onRefine={refineChecks}
        saving={saving}
        onDownload={() => saveOutputs('trial')}
        onReturn={published ? viewPublishedCatalog : returnToTrialSetup}
      />
    );

  function navigate(next: Screen) {
    onNavigate(next);
    window.requestAnimationFrame(() => heading.current?.focus());
  }

  function returnToRunSetup() {
    setSelected(runWorkflow);
    navigate('setup');
  }

  const reviewingTrial = trial.stage === 'review';
  const showingTrial = screen === 'trial' || (layouts.author === 'side' && inlineTrial);
  const currentStep =
    !showingTrial || trial.stage === 'unprepared'
      ? 'Authoring'
      : published
        ? 'Publish'
        : reviewingTrial
          ? 'Review trial'
          : 'Trial setup';
  const trialTitle = preparing
    ? 'Preparing trial'
    : published
      ? 'Workflow published'
      : reviewingTrial
        ? 'Review trial'
        : trialBusy
          ? 'Trial in progress'
          : 'Trial setup';
  const trialAction = reviewingTrial
    ? 'Review trial'
    : trialBusy
      ? 'View trial progress'
      : 'Set up trial';
  const backAction =
    screen === 'result'
      ? { label: 'Run setup', onClick: returnToRunSetup }
      : screen === 'trial'
        ? published
          ? { label: 'Workflow catalog', onClick: viewPublishedCatalog }
          : reviewingTrial
            ? { label: 'Trial setup', onClick: returnToTrialSetup }
            : { label: 'Authoring', onClick: closeTrialSetup }
        : { label: 'Workflows', onClick: () => navigate('catalog') };
  const outputs =
    screen === 'result' && run === 'ready'
      ? runWorkflow.outputs.map((kind, index) => demoOutput(kind, setup.date, index))
      : [];
  const inputPreference =
    inputPreferences[selected.id] ??
    (scenario === 'empty'
      ? { mode: 'files', folder: '' }
      : { mode: 'folder', folder: 'Weekly inspection' });

  return (
    <div className="app-preview">
      <div className="window-title">
        <BrandLogo />
        <strong>AI Inspect</strong>
        <span>Desktop preview</span>
        <div className="window-controls" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      </div>
      <div className="window-body">
        <nav className="app-nav" aria-label="AI Inspect workspace">
          <span className="nav-caption">Workspace</span>
          <button
            type="button"
            aria-current={['catalog', 'setup', 'result'].includes(screen) ? 'page' : undefined}
            onClick={() => navigate('catalog')}
          >
            <Layers3 size={17} /> Workflows
          </button>
          <button
            type="button"
            aria-current={['chat', 'trial'].includes(screen) ? 'page' : undefined}
            onClick={() => navigate('chat')}
          >
            <Sparkles size={17} /> Authoring
            {(turn === 'running' || trialBusy) && (
              <LoaderCircle className="spinner" size={15} aria-hidden="true" />
            )}
          </button>
          <div className="app-nav-footer">
            <span className="status-dot" /> Demo server
          </div>
        </nav>
        <div
          key={screen}
          className={`app-main app-main-${screen}`}
          role={screen === 'result' ? 'region' : undefined}
          aria-label={screen === 'result' ? 'Workflow results' : undefined}
          tabIndex={screen === 'result' ? 0 : undefined}
        >
          {screen === 'catalog' ? (
            <Catalog
              list={catalog}
              query={query}
              onSearch={setQuery}
              tiles={layouts.catalog === 'tiles'}
              onSelect={(workflow) => {
                setSelected(workflow);
                navigate('setup');
              }}
              onAuthor={() => navigate('chat')}
              refreshState={refreshState}
              onRefresh={refreshCatalog}
            />
          ) : (
            <>
              <Button className="back" tone="quiet" onClick={backAction.onClick}>
                <ArrowLeft size={16} /> {backAction.label}
              </Button>
              {(screen === 'chat' || screen === 'trial') && (
                <AuthoringProgress current={currentStep} />
              )}
              <div className={screen === 'chat' ? 'app-heading author-heading' : 'app-heading'}>
                <div>
                  <h2 ref={heading} tabIndex={-1}>
                    {screen === 'setup'
                      ? selected.name
                      : screen === 'result'
                        ? 'Report result'
                        : screen === 'chat'
                          ? 'Workflow authoring'
                          : trialTitle}
                  </h2>
                  <p>
                    {screen === 'setup'
                      ? 'Confirm the source files and date before you run.'
                      : screen === 'result'
                        ? 'Save the generated files to review them in your document tools.'
                        : screen === 'chat'
                          ? 'Describe the document rules, then test them on examples.'
                          : published
                            ? 'The workflow is available in the catalog.'
                            : reviewingTrial
                              ? 'Check the outputs and comparison results before publishing.'
                              : trialBusy
                                ? 'You can return to authoring while the trial runs.'
                                : 'Choose test inputs and a reference for each expected output.'}
                  </p>
                </div>
                {screen === 'chat' && (
                  <Button
                    tone="primary"
                    disabled={
                      !trialReady ||
                      turn === 'running' ||
                      (layouts.author === 'side' && inlineTrial)
                    }
                    onClick={openTrial}
                  >
                    <FlaskConical size={17} /> {trialAction} <ArrowRight size={16} />
                  </Button>
                )}
              </div>
              {screen === 'setup' && (
                <RunSetup
                  workflow={selected}
                  guided={layouts.setup === 'guided'}
                  scenario={scenario}
                  previousSetup={selected.id === runWorkflow.id ? submitted : null}
                  inputPreference={inputPreference}
                  onInputPreferenceChange={(preference) =>
                    setInputPreferences((current) => ({ ...current, [selected.id]: preference }))
                  }
                  onRun={startRun}
                />
              )}
              {screen === 'result' && (
                <section className="result-panel">
                  {run === 'running' && (
                    <div className="result-state">
                      <LoaderCircle className="spinner" size={27} />
                      <h3>Processing files</h3>
                      <p>The demo runner is preparing the result.</p>
                      <Button
                        onClick={() => {
                          window.clearTimeout(runTimer.current);
                          setRun('stopped');
                        }}
                      >
                        <Square size={15} /> Cancel run
                      </Button>
                    </div>
                  )}
                  {(run === 'failed' || run === 'stopped' || run === 'idle') && (
                    <div className="result-state">
                      <CircleAlert size={27} />
                      <h3>
                        {run === 'failed'
                          ? 'The workbook could not be validated'
                          : run === 'stopped'
                            ? 'Run cancelled'
                            : 'No result yet'}
                      </h3>
                      <p>
                        {run === 'failed'
                          ? 'A required progress column is missing. Check the workbook and confirm the files again.'
                          : 'Open run setup to start a new run.'}
                      </p>
                      <Button
                        tone="primary"
                        onClick={() => {
                          setForceError(false);
                          returnToRunSetup();
                        }}
                      >
                        Review inputs
                      </Button>
                    </div>
                  )}
                  {run === 'ready' && (
                    <>
                      <div className="result-tools">
                        <span className="tag">
                          <Check size={14} /> Files ready
                        </span>
                        {outputs.length > 1 && (
                          <Button
                            tone="primary"
                            disabled={saving}
                            onClick={() => {
                              const name = `${runWorkflow.name} - ${setup.date}.zip`;
                              void save({ name, create: () => createDemoArchive(outputs) });
                            }}
                          >
                            <ArrowDownToLine size={16} /> Save all
                          </Button>
                        )}
                      </div>
                      {outputs.length > 3 && (
                        <h3 className="output-count">Output files · {outputs.length}</h3>
                      )}
                      <ul className="file-list" aria-label="Output files">
                        {outputs.map((output) => (
                          <li className="file-result" key={output.name}>
                            <FileTypeIcon filename={output.name} large />
                            <div>
                              <h3>{output.name}</h3>
                              <p>{output.format} file</p>
                            </div>
                            <Button
                              aria-label={`Save ${output.name}`}
                              disabled={saving}
                              onClick={() => {
                                void save({
                                  name: output.name,
                                  create: () => createDemoFile(output),
                                });
                              }}
                            >
                              <ArrowDownToLine size={16} /> Save
                            </Button>
                          </li>
                        ))}
                      </ul>
                      {saveStatus && (
                        <p className="hint" role="status">
                          {saveStatus}
                        </p>
                      )}
                      {saveError && (
                        <p className="notice" role="alert">
                          {saveError}
                        </p>
                      )}
                    </>
                  )}
                </section>
              )}
              {screen === 'chat' && (
                <div className={`author-layout ${layouts.author === 'side' ? 'author-side' : ''}`}>
                  <Chat
                    key={chatSession}
                    initialPrompt={draftMessage}
                    onDraftChange={setDraftMessage}
                    messages={messages}
                    attachments={attachments}
                    turn={turn}
                    trialRunning={trialBusy}
                    onSend={send}
                    onStop={() => {
                      window.clearTimeout(turnTimer.current);
                      setTurn('stopped');
                    }}
                    onAttach={(names) =>
                      setAttachments((current) => [
                        ...current,
                        ...names
                          .filter((name) => !current.some((item) => item.name === name))
                          .map((name) => ({ id: name, name })),
                      ])
                    }
                    onRemove={(id) =>
                      setAttachments((current) => current.filter((item) => item.id !== id))
                    }
                    onSave={(request) => {
                      void save(request);
                    }}
                    saving={saving}
                  />
                  {layouts.author === 'side' && (
                    <aside className="author-trial-panel" aria-label="Trial panel">
                      {inlineTrial ? (
                        <>
                          <h3 className="trial-panel-heading">{trialTitle}</h3>
                          {trialPanel}
                        </>
                      ) : (
                        <div className="live-panel">
                          <FlaskConical size={19} />
                          <h3>Trial setup</h3>
                          <p>
                            {trialBusy
                              ? 'Open trial progress to follow the current step.'
                              : 'Choose Set up trial to prepare the workflow and its checks.'}
                          </p>
                        </div>
                      )}
                    </aside>
                  )}
                </div>
              )}
              {screen === 'trial' &&
                (trialReady || published ? (
                  trialPanel
                ) : (
                  <div className="empty">
                    <FlaskConical size={24} />
                    <h3>{turn === 'running' ? 'Drafting workflow…' : 'No trial result yet'}</h3>
                    <p>Open authoring to review the workflow draft and set up a trial.</p>
                    <Button onClick={() => navigate('chat')}>Back to authoring</Button>
                  </div>
                ))}
            </>
          )}
        </div>
      </div>
      <footer className="app-footer">
        <span>AI Inspect · v{__APP_VERSION__}</span>
        <span>Powered by "Code Inspect" Intelligence</span>
      </footer>
      {download && <SaveFileFallback download={download} onClose={closeDownload} />}
    </div>
  );
}
