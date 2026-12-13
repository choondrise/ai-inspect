import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useMutation,
  useIsMutating,
} from '@tanstack/react-query';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  FolderOpen,
  Layers3,
  ChevronRight,
  FileText,
  RefreshCw,
  Search,
  Settings,
  Unplug,
} from 'lucide-react';
import { Button } from '../shared/ui';
import { Sidebar } from '../shared/Sidebar';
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
  const pending = useIsMutating() > 0;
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
      [c.name, c.description, c.source ?? 'Server']
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    ) ?? [];
  function refresh() {
    configure.reset();
    void catalog.refetch();
  }

  const connection = busy
    ? 'Connecting…'
    : error
      ? 'Server unavailable'
      : catalog.data?.busy
        ? 'Server busy'
        : 'Server connected';
  function back() {
    select(undefined);
    refresh();
  }
  return (
    <div className="desktop">
      <div className="window-body">
        <Sidebar>
          {(collapsed) => (
            <>
              <button
                type="button"
                aria-current="page"
                aria-label="Workflows"
                title={collapsed ? 'Workflows' : undefined}
                disabled={pending || busy}
                onClick={back}
              >
                <Layers3 size={17} />
                {!collapsed && 'Workflows'}
              </button>
              {!active && (
                <button
                  type="button"
                  title="Configure connection"
                  aria-label="Configure connection"
                  disabled={busy}
                  onClick={() => configure.mutate()}
                >
                  <Settings size={17} />
                  {!collapsed && 'Connection'}
                </button>
              )}
              <div className="app-nav-footer" role="status" title={connection}>
                <span
                  className="status-dot"
                  data-state={busy || catalog.data?.busy ? 'busy' : error ? 'offline' : 'online'}
                />
                <span className={collapsed ? 'sr-only' : undefined}>{connection}</span>
              </div>
            </>
          )}
        </Sidebar>
        {active ? (
          <Report
            card={active}
            savedFolder={catalog.data?.folders?.[active.project] ?? ''}
            mode={methods[active.project] ?? 'files'}
            onMode={(mode) => remember({ ...methods, [active.project]: mode })}
            back={back}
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
                          <span className="tag">{card.source ?? 'Server'}</span>
                        </div>
                        <p>{card.description}</p>
                        <small>
                          Excel + Word → Word{card.version && <span> · v{card.version}</span>}
                        </small>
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
                {!cards.length &&
                  (busy ? (
                    <p role="status">Loading workflows…</p>
                  ) : (
                    <div className="empty" role="status">
                      <FolderOpen size={24} />
                      <h3>
                        {query.trim()
                          ? 'No matching workflows'
                          : 'No inspection workflows available.'}
                      </h3>
                      {query.trim() && (
                        <>
                          <p>Try a different search.</p>
                          <Button onClick={() => search('')}>Clear search</Button>
                        </>
                      )}
                    </div>
                  ))}
              </>
            )}
          </main>
        )}
      </div>
      <footer className="app-footer">
        <span>AI Inspect · v{__APP_VERSION__}</span>
        <span>Powered by "Code Inspect" Intelligence</span>
      </footer>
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
