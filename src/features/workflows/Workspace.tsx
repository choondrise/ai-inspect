import { VisualProcessing } from './visual/VisualProcessing';
import { OpenReply } from '../../shared/ActivityPanel';
import { DemoActivity, runDuration, finishDuration } from './DemoActivity';
import type { RailSettings, WaitScreen } from '../../shared/railSettings';
import { exampleConversation } from './simulatedUpdates';
import { correctionDraft } from './differences';
import { tourTrial } from './walkthrough';
import { demoRules, demoProposal } from './demoValidation';
import { WorkflowRules } from './WorkflowRules';
import { TrialComparison } from './TrialComparison';
import { availableRules, selectedRules } from './comparison';
import { useLanguage } from '../../shared/language';
import { Walkthrough } from './TourPlayer';
import { demoName } from './demoLabels';
import { ReviewPreferencesProvider, Welcome, Settings } from './ReviewPreferences';

import { StopReply } from '../../shared/StopReply';
import { AssistantFiles } from './DemoAssistantFiles';
import { AuthoringHeader, TrialHeader, trialTitle } from './AuthoringLayout';
import {
  ArrowDownToLine,
  ArrowLeft,
  Check,
  CircleAlert,
  FlaskConical,
  LoaderCircle,
} from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { BrandLogo } from '../../shared/BrandLogo';
import { Button } from '../../shared/ui';
import { AppWindow } from './AppDialog';
import { CaseReview } from './CaseReview';
import { trialCases } from './trialCases';
import { Chat, type Message, type ReplyFiles } from './Authoring';
import { Catalog, type RefreshState } from './Catalog';
import { newDraft, switchDraft, updateDraft, type Draft } from './drafts';
import { FileTypeIcon } from './FileTypeIcon';
import {
  exampleSetup,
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
import { SaveDialog, useSaveFile } from './SaveFile';
import { createDemoArchive, createDemoFile, demoOutput } from './simulated-documents';
import { TrialSetup, type TrialConfiguration } from './TrialSetup';
import { WorkspaceSidebar } from './WorkspaceSidebar';

type RunState = 'idle' | 'running' | 'ready' | 'failed' | 'stopped';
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

type WorkspaceProps = {
  rail: RailSettings;
  content?: ((open: (from: WaitScreen) => void) => ReactNode) | undefined;
  screen: Screen;
  layouts: Layouts;
  scenario: Scenario;
  onNavigate: (screen: Screen) => void;
};

export function Workspace(props: WorkspaceProps) {
  return (
    <ReviewPreferencesProvider>
      <Session {...props} />
      {props.screen === 'tour' && (
        <AppWindow>
          <Walkthrough
            header={<PreviewTitle />}
            layouts={props.layouts}
            exit={() => props.onNavigate('catalog')}
            settings={
              <div className="app-main">
                <Settings
                  layout={props.layouts.settings}
                  onBack={() => props.onNavigate('catalog')}
                  onReplay={() => props.onNavigate('tour')}
                />
              </div>
            }
          />
        </AppWindow>
      )}
    </ReviewPreferencesProvider>
  );
}

function PreviewTitle() {
  const hr = useLanguage().locale === 'hr';
  return (
    <div className="window-title">
      <BrandLogo />
      <strong>AI Inspect</strong>
      <span>{hr ? 'Pregled aplikacije' : 'Desktop preview'}</span>
      <div className="window-controls" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}

function Session({ rail, content, screen, layouts, scenario, onNavigate }: WorkspaceProps) {
  const { locale, t } = useLanguage();
  const hr = locale === 'hr';
  const [connected, setConnected] = useState(false);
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
    chooseLocation,
    status: saveStatus,
    error: saveError,
    saving,
    save,
    clearSaveStatus,
  } = useSaveFile();
  const [forceError, setForceError] = useState(scenario === 'issue');
  const nextId = useRef(0);
  const [drafts, setDrafts] = useState(() => [
    newDraft(0, scenario === 'empty' ? [] : starterMessages, scenario === 'issue'),
  ]);
  const active = drafts[0]!;
  const {
    id,
    messages,
    draftMessage,
    attachments,
    turn,
    checkTables,
    failedTrial,
    inlineTrial,
    trialReady,
    trial,
    chatSession,
  } = active;
  function change(patch: Partial<Draft>) {
    setDrafts((current) => updateDraft(current, id, patch));
  }
  function selectDraft(next: Draft) {
    setDrafts((current) => switchDraft(current, next));
    navigate('chat');
  }
  function newChat() {
    selectDraft(newDraft(++nextId.current));
  }
  function deleteDraft(target: number) {
    cancelTimer(target);
    if (target === id) {
      const blank = newDraft(++nextId.current);
      setDrafts((current) => [blank, ...current.filter((item) => item.id !== target)]);
      if (screen === 'trial' || screen === 'chat') navigate('chat');
    } else setDrafts((current) => current.filter((item) => item.id !== target));
  }
  function setTrial(value: Draft['trial']) {
    change({ trial: value });
  }
  function setInlineTrial(value: boolean) {
    change({ inlineTrial: value });
  }
  const preparing = trial.stage === 'preparing';
  const trialBusy = preparing || trial.stage === 'generating' || trial.stage === 'checking';
  const published = trial.stage === 'published';
  const runTimer = useRef<number | undefined>(undefined);
  const [timers] = useState(() => new Map<number, { timer: number; finish: () => void }>());
  function cancelTimer(target: number) {
    window.clearTimeout(timers.get(target)?.timer);
    timers.delete(target);
  }
  function schedule(callback: () => void, delay: number) {
    cancelTimer(id);
    const finish = () => {
      cancelTimer(id);
      callback();
    };
    timers.set(id, { timer: window.setTimeout(finish, delay), finish });
  }
  function openCompleted() {
    if (active.activityDone) timers.get(id)?.finish();
  }
  const refreshTimer = useRef<number | undefined>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(
    () => () => {
      window.clearTimeout(runTimer.current);
      timers.forEach(({ timer }) => window.clearTimeout(timer));
      timers.clear();
      window.clearTimeout(refreshTimer.current);
    },
    [timers],
  );

  if (screen === 'tour') return null;

  function refreshCatalog() {
    // The demo server publishes its extra workflow once, even if it is later deleted.
    const alreadyAvailable = refreshState !== 'idle';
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

  function openExample(from: WaitScreen) {
    const next = newDraft(
      ++nextId.current,
      from === 'replyWait' ? exampleConversation(hr) : starterMessages,
    );
    if (from === 'setupWait') next.trial = { stage: 'setup' };
    if (from === 'reviewWait') next.trial = { stage: 'review', configuration: tourTrial(locale) };
    setDrafts((current) => switchDraft(current, next));
    navigate(from === 'replyWait' ? 'chat' : 'trial');
  }
  function showCompletion(callback: () => void) {
    change({ activityDone: true });
    schedule(() => {
      change({ activityDone: false });
      callback();
    }, finishDuration);
  }
  const activityProps = {
    onOpen: openCompleted,
    settings: rail,
    done: active.activityDone,
    start: active.activityStart,
  };
  function openTrial() {
    if (trial.stage === 'unprepared') {
      change({
        trial: { stage: 'preparing' },
        activityStart: performance.now(),
        activityDone: false,
      });
      schedule(() => showCompletion(() => setTrial({ stage: 'setup' })), runDuration);
    }
    if (screen === 'chat' && layouts.author === 'side') setInlineTrial(true);
    else navigate('trial');
  }

  function cancelPreparation() {
    cancelTimer(id);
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
    const sent: Message[] = [...messages, { role: 'You', text, attachments }];
    change({
      inlineTrial: false,
      trialReady: false,
      trial: { stage: 'unprepared' },
      messages: sent,
      attachments: [],
      draftMessage: '',
      turn: 'running',
      activityStart: performance.now(),
      activityDone: false,
    });
    schedule(
      () =>
        showCompletion(() => {
          change({
            messages: [
              ...sent,
              {
                role: 'Assistant',
                text: skipTables
                  ? 'I’ll skip the table structure check. Set up a trial to review the updated checks.'
                  : restoreTables
                    ? 'I’ll include the table structure check.'
                    : 'I’ve updated the draft workflow. You can review the example output or choose your own reference in trial setup.',
                files,
              },
            ],
            comparisonChoice: undefined,
            checkTables: skipTables || restoreTables ? !skipTables : checkTables,
            failedTrial: false,
            trialReady: true,
            turn: 'idle',
          });
        }),
      runDuration,
    );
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
        type: 'report',
        inputs: 'Excel + Word',
        inputRoles: ['workbook', 'template'],
        ...previous,
        version: previous ? String(Number.parseInt(previous.version, 10) + 1) + '.0' : '1.0',
        outputs: assistantFiles.kinds,
      };
      return previous
        ? current.map((workflow) => (workflow.id === updated.id ? updated : workflow))
        : [...current, updated];
    });
    setQuery('');
    change({
      ...newDraft(id),
      failedTrial,
      chatSession: chatSession + 1,
      inlineTrial,
      trial: {
        ...trial,
        stage: 'published',
        files: assistantFiles,
        checkTables: choice.includes('word-tables'),
      },
    });
    clearSaveStatus();
  }

  function startTrial(configuration: TrialConfiguration) {
    cancelTimer(id);
    change({
      trial: { stage: 'generating', configuration },
      activityStart: performance.now(),
      activityDone: false,
    });
    if (screen === 'trial') window.requestAnimationFrame(() => heading.current?.focus());
    schedule(() => {
      setTrial({ stage: 'checking', configuration });
      schedule(
        () => showCompletion(() => setTrial({ stage: 'review', configuration })),
        runDuration - 2400,
      );
    }, 2400);
  }

  function returnToTrialSetup() {
    if (trial.configuration) {
      cancelTimer(id);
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
    change({
      draftMessage:
        draftMessage ||
        (trial.stage === 'review' && failedTrial
          ? correctionDraft(
              [
                checks.flatMap((check) =>
                  check.evidence ? [{ ...check.evidence, output: names[0] ?? check.label }] : [],
                ),
              ],
              locale,
            )
          : 'Please change the automatic checks so that '),
      chatSession: chatSession + 1,
    });
    navigate('chat');
  }

  const names = assistantOutputs.map((o) => o.name);
  const proposal = selectedRules(names, demoProposal(checkTables));
  const choice = selectedRules(names, active.comparisonChoice ?? proposal);
  const checks = trialChecks(
    failedTrial,
    published ? trial.checkTables : choice.includes('word-tables'),
  ).map((check) => ({
    ...check,
    label: demoName(check.label, locale),
    detail: demoName(check.detail, locale),
  }));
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
      <DemoActivity {...activityProps} screen="setupWait" onStop={cancelPreparation} />
    ) : trial.stage === 'setup' ? (
      <TrialSetup
        multiple
        summary={demoRules(hr)}
        comparisonControls={
          availableRules(names).length ? (
            <TrialComparison
              available={availableRules(names)}
              proposal={proposal}
              value={choice}
              change={(rules) => change({ comparisonChoice: rules })}
            />
          ) : null
        }
        key={id}
        initial={trial.configuration}
        onChange={(configuration) => setTrial({ stage: 'setup', configuration })}
        outputNames={assistantOutputs.map((output) => output.name)}
        onSaveExamples={() => saveOutputs('examples')}
        onRefine={refineChecks}
        saving={saving}
        onRun={startTrial}
        onReturn={closeTrialSetup}
      />
    ) : trial.stage === 'generating' || trial.stage === 'checking' ? (
      <DemoActivity {...activityProps} screen="reviewWait" onStop={returnToTrialSetup} />
    ) : (
      <CaseReview
        onFix={refineChecks}
        reviewHint={
          hr
            ? 'Simulirane provjere · Prije objave pregledajte datoteke.'
            : 'Simulated checks · Review the files before publishing.'
        }
        configuration={trial.configuration}
        results={trialCases(trial.configuration).map((_, index) =>
          index === 0 || !failedTrial
            ? checks
            : trialChecks(
                false,
                published ? trial.checkTables : choice.includes('word-tables'),
              ).map((check) => ({
                ...check,
                label: demoName(check.label, locale),
                detail: demoName(check.detail, locale),
              })),
        )}
        rules={<WorkflowRules summary={demoRules(hr, checks[0])} />}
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
  const stage = trial.stage === 'unprepared' ? 'setup' : trial.stage;
  const trialAction = reviewingTrial
    ? 'Review trial'
    : trialBusy
      ? 'View trial progress'
      : 'Set up trial';
  const backAction: { label: Parameters<typeof t>[0]; onClick: () => void } =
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
    <AppWindow>
      <PreviewTitle />
      {screen === 'welcome' ? (
        <Welcome
          layout={layouts.welcome}
          scenario={scenario}
          onConnected={() => {
            setConnected(true);
            navigate(connected ? 'catalog' : 'tour');
          }}
        />
      ) : (
        <div className="window-body" lang={locale}>
          <WorkspaceSidebar
            visual={screen.startsWith('visual')}
            settings={screen === 'settings'}
            navigate={navigate}
            busy={turn === 'running' || trialBusy}
            drafts={drafts}
            active={screen === 'chat' || screen === 'trial'}
            onSelect={selectDraft}
            onDelete={deleteDraft}
            onRename={(target, title) =>
              setDrafts((current) => updateDraft(current, target, { title }))
            }
          />
          <div
            key={screen}
            className={`app-main app-main-${screen}`}
            role={screen === 'result' ? 'region' : undefined}
            aria-label={screen === 'result' ? 'Workflow results' : undefined}
            tabIndex={screen === 'result' ? 0 : undefined}
          >
            {content ? (
              content(openExample)
            ) : screen === 'visual' || screen === 'visualBusy' || screen === 'visualReview' ? (
              <VisualProcessing preset={rail.reviewWait} entry={screen} scenario={scenario} />
            ) : screen === 'settings' ? (
              <Settings
                layout={layouts.settings}
                onReplay={() => navigate('tour')}
                onBack={() => navigate('catalog')}
              />
            ) : screen === 'catalog' ? (
              <Catalog
                list={catalog}
                query={query}
                onSearch={setQuery}
                tiles={layouts.catalog === 'tiles'}
                onSelect={(workflow) => {
                  setSelected(workflow);
                  navigate('setup');
                }}
                onAuthor={newChat}
                onDelete={(removed) => {
                  setCatalog((current) => current.filter((item) => item.id !== removed.id));
                  if (refreshState === 'updated') setRefreshState('current');
                }}
                onEdit={(updated) => {
                  setCatalog((current) =>
                    current.map((item) => (item.id === updated.id ? updated : item)),
                  );
                  if (selected.id === updated.id) setSelected(updated);
                }}
                refreshState={refreshState}
                onRefresh={refreshCatalog}
              />
            ) : (
              <>
                {screen === 'chat' ? (
                  <AuthoringHeader
                    heading={heading}
                    onBack={backAction.onClick}
                    current={currentStep}
                    title={active.title}
                    onNewChat={newChat}
                    onTrial={openTrial}
                    trialAction={trialAction}
                    trialDisabled={
                      !trialReady ||
                      turn === 'running' ||
                      (layouts.author === 'side' && inlineTrial)
                    }
                  />
                ) : screen === 'trial' ? (
                  <TrialHeader
                    heading={heading}
                    stage={stage}
                    completed={trialBusy && active.activityDone}
                    current={currentStep}
                    onBack={backAction.onClick}
                  />
                ) : (
                  <>
                    <Button className="back" tone="quiet" onClick={backAction.onClick}>
                      <ArrowLeft size={16} /> {t(backAction.label)}
                    </Button>
                    <div className="app-heading">
                      <div>
                        <h2 ref={heading} tabIndex={-1}>
                          {screen === 'setup'
                            ? demoName(selected.name, locale)
                            : t('Report result')}
                        </h2>
                        <p>
                          {screen === 'setup'
                            ? t('Confirm the source files and date before you run.')
                            : hr
                              ? 'Spremite izrađene datoteke i pregledajte ih u odgovarajućim programima.'
                              : 'Save the generated files to review them in your document tools.'}
                        </p>
                      </div>
                    </div>
                  </>
                )}
                {screen === 'setup' && (
                  <RunSetup
                    workflow={selected}
                    guided={layouts.setup === 'guided'}
                    scenario={scenario}
                    previousSetup={selected.id === runWorkflow.id ? submitted : null}
                    inputPreference={inputPreference}
                    onInputPreferenceChange={(preference) =>
                      setInputPreferences((current) => ({
                        ...current,
                        [selected.id]: preference,
                      }))
                    }
                    onRun={startRun}
                  />
                )}
                {screen === 'result' && (
                  <section className="result-panel">
                    {run === 'running' && (
                      <div className="result-state">
                        <LoaderCircle className="spinner" size={27} />
                        <h3>{hr ? 'Obrada datoteka' : 'Processing files'}</h3>
                        <p>
                          {hr
                            ? 'Pripremamo ogledni rezultat.'
                            : 'The demo runner is preparing the result.'}
                        </p>
                        <StopReply
                          onStop={() => {
                            window.clearTimeout(runTimer.current);
                            setRun('stopped');
                          }}
                        />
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
                            <Check size={14} /> {t('Files ready')}
                          </span>
                          {outputs.length > 1 && (
                            <Button
                              tone="primary"
                              disabled={saving}
                              onClick={() => {
                                const name = `${runWorkflow.name.replace(/[<>:"/\\|?*]/g, '-')} - ${setup.date}.zip`;
                                void save({ name, create: () => createDemoArchive(outputs) });
                              }}
                            >
                              <ArrowDownToLine size={16} /> {t('Save all')}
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
                                <h3>{demoName(output.name, locale)}</h3>
                                <p>
                                  {hr
                                    ? output.format === 'Word'
                                      ? t('Word file')
                                      : 'Tekstna datoteka'
                                    : output.format + ' file'}
                                </p>
                              </div>
                              <Button
                                aria-label={t('Save') + ' ' + demoName(output.name, locale)}
                                disabled={saving}
                                onClick={() => {
                                  void save({
                                    name: output.name,
                                    create: () => createDemoFile(output),
                                  });
                                }}
                              >
                                <ArrowDownToLine size={16} /> {t('Save')}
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
                  <div
                    className={`author-layout ${layouts.author === 'side' ? 'author-side' : ''}`}
                  >
                    <Chat
                      key={id + '-' + chatSession}
                      initialPrompt={draftMessage}
                      onDraftChange={(text) => change({ draftMessage: text })}
                      messages={messages}
                      attachments={attachments}
                      turn={turn}
                      replyStatus={<DemoActivity {...activityProps} screen="replyWait" />}
                      replyAction={
                        active.activityDone ? <OpenReply open={openCompleted} /> : undefined
                      }
                      trialRunning={trialBusy}
                      onSend={send}
                      onStop={() => {
                        cancelTimer(id);
                        change({ turn: 'stopped' });
                      }}
                      onAttach={(names) =>
                        change({
                          attachments: [
                            ...attachments,
                            ...names
                              .filter((name) => !attachments.some((item) => item.name === name))
                              .map((name) => ({ id: name, name })),
                          ],
                        })
                      }
                      onRemove={(fileId) =>
                        change({ attachments: attachments.filter((item) => item.id !== fileId) })
                      }
                      filesFor={(message) =>
                        message.role === 'Assistant' &&
                        message.files && (
                          <AssistantFiles
                            files={message.files}
                            saving={saving}
                            onSave={(request) => void save(request)}
                          />
                        )
                      }
                    />
                    {layouts.author === 'side' && (
                      <aside className="author-trial-panel" aria-label="Trial panel">
                        {inlineTrial ? (
                          <>
                            <h3 className="trial-panel-heading">{t(trialTitle(stage))}</h3>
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
      )}

      {download && (
        <SaveDialog chooseLocation={chooseLocation} download={download} onClose={closeDownload} />
      )}
    </AppWindow>
  );
}
