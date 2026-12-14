import { ArrowLeft, ArrowRight, FlaskConical, LoaderCircle, Plus } from 'lucide-react';
import type { ComponentProps, ReactNode, Ref } from 'react';
import { useLanguage } from '../../shared/language';
import { StopReply } from '../../shared/StopReply';
import { Button } from '../../shared/ui';
import { AuthoringProgress } from './AuthoringProgress';

type Progress = ComponentProps<typeof AuthoringProgress>['current'];
type HeadingProps = {
  onBack: () => void;
  busy?: boolean;
  heading?: Ref<HTMLHeadingElement>;
  current?: Progress;
};
type LoadingStage = 'preparing' | 'generating' | 'checking';
type Stage = LoadingStage | 'setup' | 'review' | 'published';

function Heading({
  current,
  busy,
  backLabel,
  title,
  description,
  repair,
  heading,
  children,
  onBack,
}: HeadingProps & {
  current: Progress;
  backLabel: string;
  title: string;
  description: string;
  repair?: boolean;
  children?: ReactNode;
}) {
  return (
    <>
      <Button className="back" tone="quiet" disabled={busy} onClick={onBack}>
        <ArrowLeft size={16} /> {backLabel}
      </Button>
      <AuthoringProgress current={current} />
      <div className={children ? 'app-heading author-heading' : 'app-heading'}>
        <div>
          <h2 ref={heading} tabIndex={-1}>
            {title}
          </h2>
          <p className={repair ? 'repair-help' : undefined}>{description}</p>
        </div>
        {children}
      </div>
    </>
  );
}

export function AuthoringHeader({
  onTrial,
  onNewChat,
  title,
  repair = false,
  trialDisabled,
  trialAction = 'Set up trial',
  current = 'Authoring',
  ...header
}: HeadingProps & {
  onTrial: () => void;
  onNewChat: () => void;
  title?: string;
  repair?: boolean;
  trialDisabled?: boolean;
  trialAction?: 'Set up trial' | 'Review trial' | 'View trial progress';
}) {
  const { t, locale } = useLanguage();
  return (
    <Heading
      {...header}
      current={current}
      backLabel={t('Workflows')}
      title={repair && title ? title : t('Workflow authoring')}
      repair={repair}
      description={
        repair
          ? t(
              'Describe the fix. Sending will reuse the failed files and diagnostics. The published version stays active until you approve the repair.',
            )
          : title || t('Describe the document rules, then test them on examples.')
      }
    >
      <div className="chat-actions">
        <Button disabled={header.busy} onClick={onNewChat}>
          <Plus size={16} /> {t('New chat')}
        </Button>
        <Button tone="primary" disabled={header.busy || trialDisabled} onClick={onTrial}>
          <FlaskConical size={17} />{' '}
          {trialAction === 'View trial progress'
            ? locale === 'hr'
              ? 'Prikaži tijek probe'
              : trialAction
            : t(trialAction)}{' '}
          <ArrowRight size={16} />
        </Button>
      </div>
    </Heading>
  );
}

export function trialTitle(stage: Stage) {
  switch (stage) {
    case 'preparing':
      return 'Preparing trial';
    case 'published':
      return 'Workflow published';
    case 'review':
      return 'Review trial';
    case 'setup':
      return 'Trial setup';
    default:
      return 'Trial in progress';
  }
}

export function TrialHeader({ stage, current, ...header }: HeadingProps & { stage: Stage }) {
  const { t } = useLanguage();
  const published = stage === 'published';
  const review = stage === 'review';
  return (
    <Heading
      {...header}
      current={current ?? (published ? 'Publish' : review ? 'Review trial' : 'Trial setup')}
      backLabel={t(published ? 'Workflow catalog' : review ? 'Trial setup' : 'Authoring')}
      title={t(trialTitle(stage))}
      description={t(
        published
          ? 'The workflow is available in the catalog.'
          : review
            ? 'Check the outputs and comparison results before publishing.'
            : stage === 'generating' || stage === 'checking'
              ? 'Running trial and checking results…'
              : stage === 'preparing'
                ? 'Preparing the automation and checks for this draft.'
                : 'Choose test inputs and a reference for each expected output.',
      )}
    />
  );
}

export function TrialLoading({ stage, onStop }: { stage: LoadingStage; onStop: () => void }) {
  const { t, locale } = useLanguage();
  const preparing = stage === 'preparing';
  const checking = stage === 'checking';
  const title = checking
    ? locale === 'hr'
      ? 'Usporedba s referentnim datotekama…'
      : 'Checking against references…'
    : t(preparing ? 'Preparing workflow and checks…' : 'Generating outputs…');
  const stop = <StopReply onStop={onStop} />;
  return (
    <section className="trial-layout" aria-label={t('Trial progress')}>
      <div className="result-state" role="status">
        <LoaderCircle className="spinner" size={27} aria-hidden="true" />
        <h3>{title}</h3>
        <p>
          {t(
            preparing
              ? 'Drafting workflow and checks…'
              : checking
                ? 'Comparing the generated files with your selected references.'
                : 'Running the draft workflow with your test files.',
          )}
        </p>
        {preparing && stop}
      </div>
      {!preparing && <div className="form-actions">{stop}</div>}
    </section>
  );
}
