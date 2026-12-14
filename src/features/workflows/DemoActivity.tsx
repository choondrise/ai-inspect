import { useEffect, useState } from 'react';
import { ActivityPanel } from '../../shared/ActivityPanel';
import { useLanguage } from '../../shared/language';
import type { RailSettings, WaitScreen } from '../../shared/railSettings';
import { simulatedTimeline } from './simulatedUpdates';

export const runDuration = 3600;
export { finishDuration } from '../../shared/railSettings';
type Props = {
  screen: WaitScreen;
  settings: RailSettings;
  done: boolean;
  start: number;
  offset?: number;
  onStop?: () => void;
  onOpen?: () => void;
};
export function DemoActivity({ screen, settings, start, done, offset, onStop, onOpen }: Props) {
  const { locale } = useLanguage();
  const hr = locale === 'hr';
  const [elapsed, setElapsed] = useState(0);
  const preview = offset !== undefined;
  useEffect(() => {
    if (done) return;
    const tick = () => setElapsed(Math.max(0, performance.now() - start));
    tick();
    const timer = window.setInterval(tick, preview ? 1000 : 200);
    return () => window.clearInterval(timer);
  }, [start, done, preview]);
  const seconds = preview ? offset + Math.floor(elapsed / 1000) : elapsed / 1000;
  const scale = preview ? 1 : screen === 'reviewWait' ? 6 : 7;
  const end = preview ? offset + (screen === 'reviewWait' ? 21 : 28) : runDuration / 1000;
  const time = done ? end : seconds;
  const timeline = simulatedTimeline(screen, time * scale, hr, done, scale);
  return (
    <ActivityPanel
      preset={settings[screen]}
      timeline={timeline}
      seconds={Math.floor(time)}
      screen={screen}
      onOpen={onOpen}
      onStop={onStop}
    />
  );
}
