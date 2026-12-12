import { QueryClient, QueryClientProvider, useQuery, useMutation } from '@tanstack/react-query';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ChevronRight, FileText, RefreshCw, Search, Settings, Unplug } from 'lucide-react';
import { Button } from '../shared/ui';
import { BrandLogo } from '../shared/BrandLogo';
import { Report } from './Report';
import type { Card, Project } from './contract';
import '../app/styles.css';
import './desktop.css';

const client = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      networkMode: 'always',
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
    mutations: { retry: false, networkMode: 'always' },
  },
});
function DesktopApp() {
  const [active, select] = useState<Card>();
  const [query, search] = useState('');
  const [methods, remember] = useState<Partial<Record<Project, 'files' | 'folder'>>>({});
  const catalog = useQuery({ queryKey: ['catalog'], queryFn: () => window.inspect.catalog({}) });
  const configure = useMutation({
    mutationFn: () => window.inspect.configure({}),
    onSuccess: (reply) => {
      if (reply.catalog) {
        client.setQueryData(['catalog'], reply);
        remember({});
        search('');
      }
    },
  });
  const error =
    configure.data?.error ??
    catalog.data?.error ??
    (catalog.isError || configure.isError ? 'Connection failed.' : undefined);
  const busy = catalog.isFetching || configure.isPending;
  const cards =
    catalog.data?.catalog?.filter((c) =>
      c.name.toLowerCase().includes(query.trim().toLowerCase()),
    ) ?? [];
  function refresh() {
    configure.reset();
    void catalog.refetch();
  }
  return (
    <div className="desktop">
      <header>
        <BrandLogo />
        <strong>AI Inspect</strong>
        <span>
          {busy
            ? 'Connecting…'
            : error
              ? 'Server unavailable'
              : catalog.data?.busy
                ? 'Server busy'
                : 'Server connected'}
        </span>
        {!active && (
          <Button
            disabled={busy}
            className="button-icon"
            title="Configure connection"
            aria-label="Configure connection"
            onClick={() => configure.mutate()}
          >
            <Settings size={17} />
          </Button>
        )}
      </header>
      {active ? (
        <Report
          card={active}
          mode={methods[active.project] ?? 'files'}
          onMode={(mode) => remember({ ...methods, [active.project]: mode })}
          back={() => {
            select(undefined);
            refresh();
          }}
        />
      ) : (
        <main className="app-main">
          <div className="app-heading">
            <h2>Workflows</h2>
          </div>
          {error ? (
            <div className="empty">
              <Unplug />
              <h3>Connection unavailable</h3>
              <p role="alert">{error}</p>
              <div className="desktop-buttons">
                <Button disabled={busy} onClick={() => configure.mutate()}>
                  Configure connection
                </Button>
                <Button tone="primary" disabled={busy} onClick={refresh}>
                  Retry
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="catalog-tools">
                <label className="search">
                  <Search size={17} />
                  <input
                    aria-label="Search workflows"
                    type="search"
                    placeholder="Search workflows"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                <div className="catalog-actions">
                  <span className="hint">
                    {cards.length} {cards.length === 1 ? 'workflow' : 'workflows'}
                  </span>
                  <Button
                    disabled={busy}
                    aria-label="Refresh workflows"
                    title="Refresh workflows"
                    className="button-icon"
                    onClick={refresh}
                  >
                    <RefreshCw size={17} className={busy ? 'spinner' : ''} />
                  </Button>
                </div>
              </div>
              {catalog.data?.busy && (
                <p role="status">Another workflow is running. Refresh when it finishes.</p>
              )}
              <div className="catalog">
                {cards.map((card) => (
                  <article key={card.project} className="workflow">
                    <span className="workflow-icon">
                      <FileText />
                    </span>
                    <div className="workflow-description">
                      <div className="workflow-name">
                        <h3>{card.name}</h3>
                      </div>
                      <p>{card.description}</p>
                      <small>Excel + Word → Word</small>
                    </div>
                    <Button
                      disabled={busy || catalog.data?.busy}
                      aria-label={'Run ' + card.name}
                      onClick={() => select(card)}
                    >
                      Run <ChevronRight size={16} />
                    </Button>
                  </article>
                ))}
              </div>
              {!cards.length && (
                <p role="status">
                  {busy
                    ? 'Loading workflows…'
                    : query
                      ? 'No matching workflows'
                      : 'No inspection workflows available.'}
                </p>
              )}
            </>
          )}
        </main>
      )}
    </div>
  );
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <DesktopApp />
    </QueryClientProvider>
  </StrictMode>,
);
