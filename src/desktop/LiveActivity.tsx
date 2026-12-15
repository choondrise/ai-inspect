import { useEffect, useState } from 'react';
import { useLanguage } from '../shared/language';
import { ActivityPanel } from '../shared/ActivityPanel';
import { approvedRail, type WaitScreen } from '../shared/railSettings';
import type { Task } from './useOperation';
import { liveTimeline } from './liveTimeline';

export function LiveActivity({ task, screen }: { task: Task; screen: WaitScreen }) {
  const hr = useLanguage().locale === 'hr';
  const [now, setNow] = useState(Date.now);
  const { startedAt, completedAt, completed, status } = task;
  useEffect(() => {
    if (completed) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [completed, startedAt]);
  const seconds = Math.max(
    0,
    status?.progress?.at(-1)?.at ?? 0,
    Math.floor(((completedAt ?? now) - startedAt) / 1000),
  );
  return (
    <ActivityPanel
      preset={approvedRail[screen]}
      timeline={liveTimeline(screen, status, seconds, completed, hr)}
      screen={screen}
      seconds={seconds}
      onOpen={task.openCompleted}
      onStop={() => void window.inspect.stop({})}
    />
  );
}
