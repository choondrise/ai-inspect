import { OpenReply } from '../../shared/ActivityPanel';
import { RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLanguage } from '../../shared/language';
import { Button } from '../../shared/ui';
import { Chat } from '../workflows/Authoring';
import { AuthoringHeader, TrialHeader } from '../workflows/AuthoringLayout';
import { exampleConversation } from '../workflows/simulatedUpdates';
import { DemoActivity } from '../workflows/DemoActivity';
import type { WaitScreen, RailSettings } from '../../shared/railSettings';
import { offsets, type TimeChoice } from './waitOptions';

const prompts = {
  en: exampleConversation(false).slice(0, 1),
  hr: exampleConversation(true).slice(0, 1),
};

type PreviewProps = {
  screen: WaitScreen;
  settings: RailSettings;
  time: TimeChoice;
  open: () => void;
};
export function WaitPreview(props: PreviewProps) {
  const [stopped, setStopped] = useState(false);
  const hr = useLanguage().locale === 'hr';
  if (stopped)
    return (
      <div className="empty">
        <h3 role="status">{hr ? 'Simulacija je zaustavljena' : 'Simulation stopped'}</h3>
        <Button onClick={() => setStopped(false)}>
          <RotateCcw size={16} />
          {hr ? 'Ponovi simulaciju' : 'Replay simulation'}
        </Button>
      </div>
    );
  return <Simulation {...props} stop={() => setStopped(true)} />;
}

function Simulation({ screen, settings, time, open, stop }: PreviewProps & { stop: () => void }) {
  const hr = useLanguage().locale === 'hr';
  const [start] = useState(() => performance.now());
  const [done, setDone] = useState(time === 'done');
  const offset =
    time === 'start' ? { replyWait: 15, setupWait: 8, reviewWait: 9 }[screen] : offsets[time];
  const duration = screen === 'reviewWait' ? 21 : 28;
  useEffect(() => {
    if (done) return;
    const timer = window.setTimeout(() => setDone(true), duration * 1000);
    return () => window.clearTimeout(timer);
  }, [done, duration]);
  const status = (
    <DemoActivity
      settings={settings}
      screen={screen}
      start={start}
      done={done}
      offset={offset}
      onOpen={open}
      onStop={stop}
    />
  );
  if (screen === 'replyWait')
    return (
      <>
        <AuthoringHeader onBack={open} busy trialDisabled onTrial={open} onNewChat={open} />
        <div className="author-layout">
          <Chat
            messages={prompts[hr ? 'hr' : 'en']}
            attachments={[]}
            turn="running"
            trialRunning={false}
            busy
            initialPrompt=""
            onDraftChange={() => {}}
            onSend={() => {}}
            onRemove={() => {}}
            onStop={stop}
            filesFor={() => null}
            replyStatus={status}
            replyAction={done ? <OpenReply open={open} /> : undefined}
          />
        </div>
      </>
    );
  return (
    <>
      <TrialHeader
        completed={done}
        stage={screen === 'setupWait' ? 'preparing' : 'checking'}
        onBack={open}
        busy
      />
      {status}
    </>
  );
}
