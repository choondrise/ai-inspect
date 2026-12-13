import { useLanguage } from '../shared/language';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { Operation } from './workflow';
import type { Reply } from './contract';
export function useOperation(observe: (reply: Reply) => void) {
  const { t } = useLanguage();
  const task = useMutation({
    onSuccess: observe,
    mutationFn: (operation: Operation) => window.inspect.workflow({ operation }),
    gcTime: 0,
  });
  const polling = useQuery({
    queryKey: ['operation-status', task.submittedAt],
    gcTime: 0,
    queryFn: () => window.inspect.status({}),
    refetchInterval: (query) =>
      ['checking', 'uploading'].includes(query.state.data?.status?.stage ?? '') ? 100 : 400,
    enabled: task.isPending,
  });
  const stage = polling.data?.status;
  const kind = task.isPending ? task.variables.kind : undefined;
  const label =
    kind === 'prepare'
      ? t('Drafting workflow and checks…')
      : kind === 'trial'
        ? t('Running trial and checking results…')
        : kind === 'chat'
          ? ''
          : kind === 'execute'
            ? t('Running workflow…')
            : kind === 'download'
              ? t('Saving files…')
              : t('Please wait…');
  function run(op: Operation, done?: (reply: Reply) => void, failed?: () => void) {
    task.mutate(op, {
      onError: () => failed?.(),
      onSuccess(reply) {
        if (!reply.error) done?.(reply);
        else failed?.();
      },
    });
  }
  return {
    run,
    loginRequired: task.data?.account?.state === 'signedOut',
    failedRun: task.data?.failedRun,
    pending: task.isPending,
    kind,
    reset: task.reset,
    error: task.data?.error ?? (task.isError ? 'Connection failed.' : undefined),
    notice: task.data?.notice,
    upload: kind === 'chat' && stage?.stage === 'uploading' ? stage.percent : undefined,
    progress:
      kind === 'chat' && stage?.stage === 'uploading'
        ? ''
        : stage?.stage === 'stopping'
          ? t('Stopping…')
          : stage?.percent !== undefined
            ? t(stage.stage) + ' ' + stage.percent + '%'
            : label,
  };
}
export type Task = ReturnType<typeof useOperation>;
