import { useEffect, useState } from 'react';
import { ActivityFeedback } from '../../../shared/ActivityFeedback';
import { Button } from '../../../shared/ui';
import { finishDuration, type RailPreset } from '../../../shared/railSettings';

const steps = [
  {
    at: 0,
    title: 'Reading documents',
    text: 'Preparing working copies and locating the selected fields.',
  },
  {
    at: 1,
    title: 'Checking sources',
    text: 'Matching the selected cells and text to your instructions.',
  },
  {
    at: 2,
    title: 'Applying instructions',
    text: 'Updating the copies while keeping the originals unchanged.',
  },
  {
    at: 3,
    title: 'Preparing previews',
    text: 'Checking the results and marking changes for review.',
  },
  {
    at: 4,
    title: 'Documents ready',
    text: 'Compare the copies with the originals before downloading.',
  },
] as const;
export const processingDuration = (steps.length - 1) * 1000 + finishDuration;
export function VisualActivity({ preset, cancel }: { preset: RailPreset; cancel: () => void }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const id = setInterval(() => setSeconds(Math.floor((performance.now() - start) / 1000)), 150);
    return () => clearInterval(id);
  }, []);
  const index = Math.min(seconds, steps.length - 1);
  const done = index === steps.length - 1;
  return (
    <section className="vp vp-activity feedback-layout" data-placement="panel">
      <h1>Processing documents</h1>
      <div className="feedback-stage">
        <ActivityFeedback
          preset={preset}
          seconds={seconds}
          inline={false}
          timeline={{
            source: 'server',
            done,
            current: steps[index] ?? steps[0],
            history: steps.slice(0, index),
            upcoming: steps.slice(index + 1).map((s) => s.title),
          }}
        />
      </div>
      <div className="form-actions trial-footer">
        <Button disabled={done} onClick={cancel}>
          Cancel
        </Button>
      </div>
    </section>
  );
}
