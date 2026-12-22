import { finishDuration } from '../shared/railSettings';
import { useLanguage } from '../shared/language';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { Operation } from './workflow';
import type { Reply, Status } from './contract';
import { useEffect, useRef, useState } from 'react';

type Completion = { at: number; status: Status | undefined };
function shouldHold(operation: Operation, reply: Reply) {
  if (reply.error || !reply.execution) return false;
  return (
    operation.kind === 'visualRun' ||
    operation.kind === 'chat' ||
    (operation.kind === 'prepare' && !!reply.execution.candidate) ||
    (operation.kind === 'trial' && !!reply.execution.review)
  );
}

// Align server elapsed times with the local action, including upload time.
function fromSubmission(status: Status | undefined, submittedAt: number) {
  if (!status?.progress || !status.runStartedAt) return status;
  const delay = Math.max(0, status.runStartedAt - submittedAt);
  return {
    ...status,
    progress: status.progress.map((event) => ({
      ...event,
      at: event.at + Math.floor(delay / 1000),
    })),
  };
}

export function useOperation(observe: (reply: Reply) => void) {
  const { t } = useLanguage();
  const [completion, setCompletion] = useState<Completion>();
  const release = useRef<(() => void) | undefined>(undefined);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      release.current?.();
    };
  }, []);
  const task = useMutation({
    async onSuccess(reply, operation) {
      observe(reply);
      if (!mounted.current || !shouldHold(operation, reply)) return;
      setCompletion({ at: Date.now(), status: reply.status });
      // Keep the mutation pending so opening early and automatic advancement
      // complete through exactly the same callback, with navigation still locked.
      await new Promise<void>((resolve) => {
        function advance() {
          window.clearTimeout(timer);
          release.current = undefined;
          resolve();
        }
        const timer = window.setTimeout(advance, finishDuration);
        release.current = advance;
      });
    },
    mutationFn: (operation: Operation) => window.inspect.workflow({ operation }),
    gcTime: 0,
  });
  const polling = useQuery({
    queryKey: ['operation-status', task.submittedAt],
    gcTime: 0,
    queryFn: () => window.inspect.status({}),
    refetchInterval: (query) =>
      ['checking', 'uploading', 'downloading'].includes(query.state.data?.status?.stage ?? '')
        ? 100
        : 400,
    enabled: task.isPending && !completion,
  });
  const completed = task.isPending && !!completion;
  const stage = task.isPending
    ? fromSubmission(completion?.status ?? polling.data?.status, task.submittedAt)
    : undefined;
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
  function run(op: Operation, done?: (reply: Reply) => void, failed?: (reply?: Reply) => void) {
    if (task.isPending) return;
    setCompletion(undefined);
    task.mutate(op, {
      onError: () => failed?.(),
      onSuccess(reply) {
        if (!reply.error) done?.(reply);
        else failed?.(reply);
      },
    });
  }
  return {
    run,
    startedAt: task.submittedAt,
    completedAt: completed ? completion.at : undefined,
    status: stage,
    lastTransfer: polling.data?.status?.transfer,
    completed,
    openCompleted: () => release.current?.(),
    loginRequired: task.data?.account?.state === 'signedOut',
    failedRun: task.data?.failedRun,
    failedCase: task.data?.failedCase,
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
