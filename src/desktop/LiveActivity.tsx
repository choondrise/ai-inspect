import { useEffect, useState } from 'react';
import { useLanguage } from '../shared/language';
import { ActivityPanel } from '../shared/ActivityPanel';
import { approvedRail, type WaitScreen } from '../shared/railSettings';
import type { Task } from './useOperation';
import { liveTimeline } from './liveTimeline';

export function LiveActivity({
  task,
  screen,
  visual,
}: {
  visual?: boolean;
  task: Task;
  screen: WaitScreen;
}) {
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
  const timeline = liveTimeline(visual ? 'replyWait' : screen, status, seconds, completed, hr);
  if (visual && !completed && status?.stage !== 'stopping')
    timeline.upcoming = [hr ? 'Pregled rezultata' : 'Review results'];
  if (visual && completed)
    timeline.current = {
      ...timeline.current,
      title: hr ? 'Odgovor poslužitelja' : 'Server response',
      text: hr ? 'Otvaram odgovor za pregled.' : 'Opening the response for review.',
    };
  if (visual && !completed && status?.stage === 'downloading')
    timeline.current = {
      ...timeline.current,
      title: hr ? 'Provjera rezultata' : 'Verifying results',
      text: hr
        ? 'Preuzimam i provjeravam dokumente za pregled.'
        : 'Retrieving and checking the output files for preview.',
    };
  return (
    <ActivityPanel
      preset={approvedRail[screen]}
      timeline={timeline}
      screen={screen}
      seconds={seconds}
      onOpen={task.openCompleted}
      onStop={() => void window.inspect.stop({})}
    />
  );
}
