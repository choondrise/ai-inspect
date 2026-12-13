import { useLanguage } from '../shared/language';
import { StopReply } from '../shared/StopReply';
import { ArrowDownToLine } from 'lucide-react';
import { Button } from '../shared/ui';
import { FileTypeIcon } from '../features/workflows/FileTypeIcon';
import type { Execution } from './workflow';
import type { Task } from './useOperation';
export function Feedback({ task }: { task: Task }) {
  const { message } = useLanguage();
  if (task.kind === 'chat')
    return task.progress ? <span role="status">{task.progress}</span> : null;
  if (task.pending)
    return (
      <div className="desktop-buttons">
        <span role="status">{task.progress}</span>
        {['execute', 'trial', 'download', 'prepare'].includes(task.kind ?? '') && (
          <StopReply onStop={() => void window.inspect.stop({})} />
        )}
      </div>
    );
  return task.error ? (
    <p role="alert">{message(task.error)}</p>
  ) : task.notice ? (
    <p role="status">{message(task.notice)}</p>
  ) : null;
}
export function Results({
  result,
  task,
  chat = false,
}: {
  result: Execution;
  task: Task;
  chat?: boolean;
}) {
  const { t, countLabel } = useLanguage();
  if (!result.outputs.length) return null;
  const archive = chat && result.outputs.length > 3;
  const { id } = result;
  return (
    <div className={chat ? 'assistant-files' : 'live-results'}>
      {!chat && result.outputs.length > 1 && (
        <Button disabled={task.pending} onClick={() => task.run({ kind: 'download', id })}>
          {t('Save all')}
        </Button>
      )}
      {(archive ? ['Examples.zip'] : result.outputs).map((name, index) => (
        <div className="assistant-file" key={name}>
          <FileTypeIcon filename={name} />
          <div className="assistant-file-details">
            <span>{name}</span>
            {archive && <small>{countLabel(result.outputs.length, 'file')}</small>}
          </div>
          <Button
            className="assistant-file-download"
            aria-label={t('Download') + ' ' + name}
            title={t('Download') + ' ' + name}
            disabled={task.pending}
            onClick={() => task.run({ kind: 'download', id, index, archive })}
          >
            <ArrowDownToLine size={16} />
          </Button>
        </div>
      ))}
    </div>
  );
}
