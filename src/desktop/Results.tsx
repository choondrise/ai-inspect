import { AssistantDownloads } from '../features/workflows/AssistantDownloads';
import { useLanguage } from '../shared/language';
import { StopReply } from '../shared/StopReply';
import type { Execution } from './workflow';
import type { Task } from './useOperation';
export function Feedback({ task }: { task: Task }) {
  const { message, t } = useLanguage();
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
    <p role="alert">
      {task.failedCase !== undefined && (
        <strong>
          {t('Case')} {task.failedCase + 1} ·{' '}
        </strong>
      )}
      {message(task.error)}
    </p>
  ) : task.notice ? (
    <p role="status">{message(task.notice)}</p>
  ) : null;
}
export function Results({ result, task }: { result: Execution; task: Task }) {
  if (!result.outputs.length) return null;
  const archive = result.outputs.length > 3;
  return (
    <AssistantDownloads
      names={archive ? ['Examples.zip'] : result.outputs}
      archivedCount={archive ? result.outputs.length : undefined}
      saving={task.pending}
      onSave={(index) => task.run({ kind: 'download', id: result.id, index, archive })}
    />
  );
}
