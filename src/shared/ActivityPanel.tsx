import { ActivityFeedback, type ActivityTimeline } from './ActivityFeedback';
import { StopReply } from './StopReply';
import { useLanguage } from './language';
import type { RailPreset, WaitScreen } from './railSettings';
import { Button } from './ui';

export function OpenReply({ open }: { open: () => void }) {
  const hr = useLanguage().locale === 'hr';
  return (
    <Button tone="primary" onClick={open}>
      {hr ? 'Otvori odgovor' : 'Open reply'}
    </Button>
  );
}

export function ActivityPanel({
  screen,
  preset,
  seconds,
  timeline,
  onOpen,
  onStop,
}: {
  screen: WaitScreen;
  preset: RailPreset;
  seconds: number;
  timeline: ActivityTimeline;
  onOpen?: (() => void) | undefined;
  onStop?: (() => void) | undefined;
}) {
  const { locale, t } = useLanguage();
  const hr = locale === 'hr';
  const done = timeline.done;
  const rail = (
    <ActivityFeedback
      preset={preset}
      timeline={timeline}
      seconds={seconds}
      inline={screen === 'replyWait'}
    />
  );
  if (screen === 'replyWait') return rail;
  const setup = screen === 'setupWait';
  return (
    <section
      className="trial-layout feedback-layout"
      aria-label={t('Trial progress')}
      data-placement="panel"
    >
      <div className="feedback-stage">{rail}</div>
      <div className="form-actions trial-footer">
        {done
          ? onOpen && (
              <Button onClick={onOpen} tone="primary">
                {setup
                  ? hr
                    ? 'Otvori postavke probe'
                    : 'Open trial setup'
                  : hr
                    ? 'Otvori rezultate'
                    : 'Open results'}
              </Button>
            )
          : onStop && <StopReply onStop={onStop} />}
      </div>
    </section>
  );
}
