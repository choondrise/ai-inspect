import { useMutation, useQuery } from '@tanstack/react-query';
import type { Operation } from './workflow';
import type { Reply } from './contract';
export function useOperation() {
  const task = useMutation({
    mutationFn: (operation: Operation) => window.inspect.workflow({ operation }),
    gcTime: 0,
  });
  const polling = useQuery({
    queryKey: ['operation-status'],
    queryFn: () => window.inspect.status({}),
    refetchInterval: 400,
    enabled: task.isPending,
  });
  const stage = polling.data?.status;
  const kind = task.isPending ? task.variables.kind : undefined;
  const label =
    kind === 'prepare'
      ? 'Drafting workflow and checks…'
      : kind === 'trial'
        ? 'Running trial and checking results…'
        : kind === 'chat'
          ? 'Assistant is typing…'
          : kind === 'execute'
            ? 'Running workflow…'
            : kind === 'download'
              ? 'Saving files…'
              : 'Please wait…';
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
    pending: task.isPending,
    kind,
    reset: task.reset,
    error: task.data?.error ?? (task.isError ? 'Connection failed.' : undefined),
    notice: task.data?.notice,
    progress:
      stage?.stage === 'stopping'
        ? 'Stopping…'
        : stage?.percent !== undefined
          ? stage.stage + ' ' + stage.percent + '%'
          : label,
  };
}
export type Task = ReturnType<typeof useOperation>;
