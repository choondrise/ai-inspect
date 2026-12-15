import { ActivityPanel } from '../../shared/ActivityPanel';
import { approvedRail } from '../../shared/railSettings';
import { simulatedTimeline } from './simulatedUpdates';
import { demoRules, demoProposal } from './demoValidation';
import { WorkflowRules } from './WorkflowRules';
import { TrialComparison } from './TrialComparison';
import { availableRules, selectedRules } from './comparison';
import { useState, type ReactNode } from 'react';
import { ArrowLeft, LoaderCircle } from 'lucide-react';
import { useLanguage } from '../../shared/language';
import { Button } from '../../shared/ui';
import { StopReply } from '../../shared/StopReply';
import { walkthroughHr } from './walkthroughHr';
import { walkthrough, tourReport, tourTrial, type Scene } from './walkthrough';
import { Spotlight } from './Spotlight';
import { WorkspaceSidebar } from './WorkspaceSidebar';
import { workflows, trialChecks, type Layouts } from './model';
import { Catalog } from './Catalog';
import { RunSetup } from './RunSetup';
import { AuthoringHeader, TrialHeader } from './AuthoringLayout';
import { Chat, Trial } from './Authoring';
import { TrialSetup } from './TrialSetup';
import { demoName } from './demoLabels';
import { AssistantDownloads } from './AssistantDownloads';
import { RunResults } from './RunResults';

// Inert examples share the actual controls. No file handles, server actions or user drafts.
const inactive = () => undefined;
export function Walkthrough({
  layouts,
  exit,
  settings,
  header,
}: {
  layouts: Layouts;
  exit: () => void;
  settings: ReactNode;
  header?: ReactNode;
}) {
  const [index, setIndex] = useState(0);
  const { locale, t } = useLanguage();
  const hr = locale === 'hr';
  const { scene, ...step } = walkthrough[index]!;
  const screen =
    scene === 'confirm'
      ? 'setup'
      : scene === 'review'
        ? 'trial'
        : scene === 'running' || scene === 'batch'
          ? 'result'
          : scene === 'reply'
            ? 'chat'
            : scene;

  const section =
    screen === 'settings'
      ? t('Settings')
      : screen === 'trial'
        ? hr
          ? 'Probe'
          : 'Trials'
        : screen === 'chat'
          ? t('Authoring')
          : screen === 'catalog'
            ? t('Workflows')
            : hr
              ? 'Pokretanje i pregled'
              : 'Run & review';

  return (
    <>
      {header}
      <div className="window-body" lang={locale} inert>
        <WorkspaceSidebar
          settings={screen === 'settings'}
          active={screen === 'chat' || screen === 'trial'}
          drafts={[]}
          busy={scene === 'reply'}
          navigate={inactive}
          onSelect={inactive}
          onDelete={inactive}
          onRename={inactive}
        />
        {screen === 'settings' ? (
          settings
        ) : scene === 'result' || scene === 'batch' ? (
          <SampleResults batch={scene === 'batch'} />
        ) : (
          <div key={screen} className={'app-main app-main-' + screen}>
            <TourScene scene={scene} layouts={layouts} />
          </div>
        )}
      </div>
      <Spotlight
        target={step.target}
        {...(hr ? walkthroughHr[step.title] : step)}
        section={section}
        index={index}
        total={walkthrough.length}
        layout={layouts.tour}
        onSkip={exit}
        onNext={() => (index === walkthrough.length - 1 ? exit() : setIndex(index + 1))}
        onBack={() => setIndex(Math.max(0, index - 1))}
      />
    </>
  );
}
function SampleResults({ batch }: { batch: boolean }) {
  const { locale, t } = useLanguage();
  const report = tourReport(locale);
  const names = batch
    ? [
        demoName('Site notes register.txt', locale),
        demoName('Follow-up summary - 2026-11-27.txt', locale),
      ]
    : [report];
  return (
    <RunResults
      name={batch ? t('Report result') : report}
      outputs={names}
      busy={false}
      onSave={inactive}
      {...(batch ? { onSaveAll: inactive } : {})}
      onReturn={inactive}
      back={inactive}
      feedback={null}
    />
  );
}
function TourScene({ scene, layouts }: { scene: Scene; layouts: Layouts }) {
  const { locale, t } = useLanguage();
  const hr = locale === 'hr';
  const sample = workflows[0]!;
  if (scene === 'catalog')
    return (
      <Catalog
        list={workflows}
        tiles={layouts.catalog === 'tiles'}
        query=""
        onSearch={inactive}
        onEdit={inactive}
        onAuthor={inactive}
        onSelect={inactive}
        onRefresh={inactive}
        refreshState="idle"
      />
    );
  if (scene === 'setup' || scene === 'confirm')
    return (
      <>
        <Button className="back" tone="quiet">
          <ArrowLeft size={16} />
          {t('Workflows')}
        </Button>
        <div className="app-heading">
          <div>
            <h2>{demoName(sample.name, locale)}</h2>
            <p>{t('Confirm the source files and date before you run.')}</p>
          </div>
        </div>
        <RunSetup
          workflow={sample}
          scenario="example"
          guided={layouts.setup === 'guided'}
          previewStep={scene === 'confirm' ? 2 : 1}
          previousSetup={null}
          inputPreference={{ mode: 'folder', folder: 'Weekly inspection' }}
          onInputPreferenceChange={inactive}
          onRun={inactive}
        />
      </>
    );
  if (scene === 'running')
    return (
      <section className="result-panel">
        <div className="result-state">
          <LoaderCircle className="spinner" size={27} />
          <h3>{hr ? 'Obrada datoteka' : 'Processing files'}</h3>
          <StopReply onStop={inactive} />
        </div>
      </section>
    );
  if (scene === 'chat' || scene === 'reply')
    return (
      <>
        <AuthoringHeader
          onBack={inactive}
          onNewChat={inactive}
          onTrial={inactive}
          trialDisabled={scene === 'reply'}
        />
        <div className="author-layout">
          <Chat
            initialPrompt=""
            attachments={[]}
            turn={scene === 'reply' ? 'running' : 'idle'}
            replyStatus={
              <ActivityPanel
                screen="replyWait"
                seconds={6}
                preset={approvedRail.replyWait}
                timeline={simulatedTimeline('replyWait', 6, hr)}
              />
            }
            trialRunning={false}
            onSend={inactive}
            onStop={inactive}
            onRemove={inactive}
            onDraftChange={inactive}
            messages={[
              {
                role: 'You',
                text: hr
                  ? 'Izradite tjedni izvještaj o pregledu iz radne knjige napretka i prethodnog izvještaja u Wordu.'
                  : 'Build a weekly inspection report from the progress workbook and the previous Word report.',
              },
              {
                role: 'Assistant',
                text: hr
                  ? 'Povezat ću retke prema broju stavke, ažurirati napredak i zadržati slike iz predloška. Ako broj nedostaje ili se ponavlja, obrada će se zaustaviti.'
                  : 'I’ll match rows by item number, update the progress fields, and keep the template images. Missing or duplicate item numbers will stop the run.',
              },
            ]}
            filesFor={(message) =>
              message.role === 'Assistant' && (
                <AssistantDownloads names={[tourReport(locale)]} saving={false} onSave={inactive} />
              )
            }
          />
        </div>
      </>
    );
  const checks = trialChecks(false, true).map((check) => ({
    ...check,
    label: demoName(check.label, locale),
    detail: demoName(check.detail, locale),
  }));
  return (
    <>
      <TrialHeader stage={scene === 'trial' ? 'setup' : 'review'} onBack={inactive} />
      {scene === 'trial' ? (
        <TrialSetup
          initial={tourTrial(locale)}
          summary={demoRules(hr)}
          comparisonControls={
            <TrialComparison
              available={availableRules([tourReport(locale)])}
              proposal={demoProposal(true)}
              value={selectedRules([tourReport(locale)], demoProposal(true))}
              change={inactive}
            />
          }
          outputNames={[tourReport(locale)]}
          onChange={inactive}
          onRun={inactive}
          onRefine={inactive}
          saving={false}
          onSaveExamples={inactive}
          onReturn={inactive}
        />
      ) : (
        <Trial
          configuration={tourTrial(locale)}
          checks={checks}
          rules={<WorkflowRules summary={demoRules(hr, checks[0])} />}
          onPublish={inactive}
          onRefine={inactive}
          saving={false}
          published={false}
          onDownload={inactive}
          onReturn={inactive}
          reviewHint={
            hr
              ? 'Simulirane provjere · Prije objave pregledajte datoteke.'
              : 'Simulated checks · Review the files before publishing.'
          }
        />
      )}
    </>
  );
}
