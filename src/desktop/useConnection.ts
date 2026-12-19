import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useConnectionLabel } from './Preferences';
import type { AccountAccess } from './Account';
import type { Reply } from './contract';

export function useConnection(onInstalled: (first: boolean) => void) {
  const client = useQueryClient();
  const [access, setAccess] = useState<AccountAccess>('unknown');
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
      onInstalled(catalog.data?.connection === 'unconfigured');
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
    if (reply.folders)
      client.setQueryData<Reply>(
        ['catalog'],
        (current) =>
          current ? { ...current, folders: { ...current.folders, ...reply.folders } } : current,
        { updatedAt: catalog.dataUpdatedAt },
      );
    const connection = reply.connection;
    if (connection && reply.error)
      client.setQueryData<Reply>(['catalog'], (current) =>
        current ? { ...current, connection } : current,
      );
  }
  return {
    observe,
    data,
    access,
    onAccess: setAccess,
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
