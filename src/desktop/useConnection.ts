import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useConnectionLabel } from './Preferences';
import type { AccountAccess } from './Account';
import type { Reply } from './contract';

export function useConnection(onInstalled: () => void) {
  const client = useQueryClient();
  const [access, setAccess] = useState<AccountAccess>('unknown');
  const [prompt, showPrompt] = useState(false);
  const catalog = useQuery({
    queryKey: ['catalog'],
    queryFn: () => window.inspect.catalog({}),
    staleTime: Infinity,
  });
  const configure = useMutation({
    mutationFn: () => window.inspect.configure({}),
    onSuccess(reply) {
      if (!reply.catalog) return;
      client.setQueryData(['catalog'], reply);
      setAccess('unknown');
      showPrompt(!!reply.accountSupported && !!reply.authoring);
      onInstalled();
    },
  });
  const busy = catalog.isFetching || configure.isPending;
  const data = catalog.data;
  const error = catalog.isError
    ? 'Connection failed.'
    : data?.connection === 'unconfigured'
      ? undefined
      : data?.error;
  const state = catalog.isError ? 'offline' : data?.connection;
  const label = useConnectionLabel(state, busy);
  function refresh() {
    configure.reset();
    void catalog.refetch();
  }
  function observe(reply: Reply) {
    if (reply.account?.state === 'signedOut') setAccess('signedOut');
    const connection = reply.connection;
    if (connection && reply.error)
      client.setQueryData<Reply>(['catalog'], (current) =>
        current ? { ...current, connection } : current,
      );
  }
  function onAccess(next: AccountAccess) {
    setAccess(next);
    if (next === 'ready') showPrompt(false);
  }
  return {
    observe,
    data,
    access,
    prompt,
    dismiss: () => showPrompt(false),
    onAccess,
    busy,
    error,
    label,
    refresh,
    tone:
      busy || state === 'busy' || state === 'maintenance'
        ? 'busy'
        : state === 'online'
          ? 'online'
          : 'offline',
    setup: {
      data,
      busy,
      refresh,
      configure: () => configure.mutate(),
      error: configure.data?.error ?? (configure.isError ? 'Connection failed.' : error),
    },
    checked: catalog.dataUpdatedAt,
  };
}
