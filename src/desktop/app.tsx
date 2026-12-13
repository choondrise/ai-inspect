import { AppWindow } from '../features/workflows/AppDialog';
import { DraftHistory } from '../features/workflows/DraftHistory';
import { hasContent } from '../features/workflows/drafts';
import { WorkflowEditor, WorkflowIcon } from '../features/workflows/WorkflowEditor';
import type { Workflow } from '../features/workflows/model';
import type { SavedCard } from './workflow';
import { Author, blank, type Conversation } from './Author';
import { RunCustom } from './RunCustom';
import { useOperation } from './useOperation';
import { Feedback } from './Results';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useMutation,
  useIsMutating,
} from '@tanstack/react-query';
import { StrictMode, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import {
  FolderOpen,
  Layers3,
  Sparkles,
  Pencil,
  ChevronRight,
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
function presentation(c: SavedCard | Card): Workflow {
  if ('project' in c)
    return {
      ...c,
      id: c.project,
      icon: c.icon ?? 'Document',
      iconColor: c.iconColor ?? 'Blue',
      source: 'Built-in',
      version: c.version ?? '',
      type: 'report',
      inputs: '',
      inputRoles: [],
      outputs: [],
    };
  return {
    id: c.id,
    name: c.name,
    description: c.description ?? c.conditions.slice(0, 2000),
    icon: c.icon ?? 'Layers',
    iconColor: c.iconColor ?? 'Blue',
    source: 'Published',
    version: String(c.version),
    type: 'text',
    inputs: '',
    inputRoles: [],
    outputs: [],
  };
}
function DesktopApp() {
  const task = useOperation();
  const [author, showAuthor] = useState(false);
  const [custom, choose] = useState<SavedCard>();
  const [editing, edit] = useState<Workflow>();
  const [drafts, setDrafts] = useState<Conversation[]>([blank(0)]);
  const serial = useRef(0);
  const draft = drafts[0]!;
  function open(next: Conversation) {
    if (task.pending) return;
    select(undefined);
    choose(undefined);
    task.reset();
    showAuthor(true);
    setDrafts([next, ...drafts.filter((d) => d.id !== next.id && hasContent(d))]);
  }
  function fresh() {
    open(blank(++serial.current));
  }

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
        setDrafts([blank(++serial.current)]);
        task.reset();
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
  const saved = (catalog.data?.custom ?? []).filter((c) =>
    (c.name + ' ' + (c.description ?? c.conditions))
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const count = cards.length + saved.length;
  const enabled = catalog.data?.authoring && !error;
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
    choose(undefined);
    showAuthor(false);
    task.reset();
    refresh();
  }
  return (
    <AppWindow className="desktop">
      <div className="window-body">
        <Sidebar>
          {(collapsed, expand) => (
            <>
              <button
                type="button"
                aria-current={!author ? 'page' : undefined}
                aria-label="Workflows"
                title={collapsed ? 'Workflows' : undefined}
                disabled={pending || busy}
                onClick={back}
              >
                <Layers3 size={17} />
                {!collapsed && 'Workflows'}
              </button>
              <button
                type="button"
                aria-label="Authoring"
                title={enabled ? 'Authoring' : 'Connect to a server with authoring support'}
                disabled={!enabled || pending || busy}
                aria-current={author ? 'page' : undefined}
                onClick={() => (hasContent(draft) ? open(draft) : fresh())}
              >
                <Sparkles size={17} />
                {!collapsed && 'Authoring'}
              </button>
              {enabled && (
                <div className="live-history" inert={pending || busy}>
                  <DraftHistory
                    collapsed={collapsed}
                    onExpand={expand}
                    active={author}
                    drafts={drafts}
                    onSelect={(item) => open(drafts.find((d) => d.id === item.id)!)}
                    onRename={(id, title) =>
                      setDrafts(drafts.map((d) => (d.id === id ? { ...d, title } : d)))
                    }
                    onDelete={(id) => {
                      const rest = drafts.filter((d) => d.id !== id);
                      setDrafts(rest.length ? rest : [blank(++serial.current)]);
                      task.reset();
                    }}
                  />
                </div>
              )}
              {!active && !author && !custom && (
                <button
                  type="button"
                  title="Configure connection"
                  aria-label="Configure connection"
                  disabled={busy || pending}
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
        {author ? (
          <Author
            key={draft.id}
            task={task}
            draft={draft}
            update={(next) =>
              setDrafts((current) => current.map((d) => (d.id === next.id ? next : d)))
            }
            fresh={fresh}
            back={back}
            published={() => {
              const rest = drafts.slice(1);
              setDrafts([blank(draft.id), ...rest]);
              search('');
              refresh();
            }}
          />
        ) : custom ? (
          <RunCustom task={task} card={custom} back={back} />
        ) : active ? (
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
                      {count} {count === 1 ? 'workflow' : 'workflows'}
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
                    {enabled && (
                      <Button tone="primary" disabled={pending || busy} onClick={fresh}>
                        New workflow
                      </Button>
                    )}
                  </div>
                </div>
                {catalog.data?.busy && (
                  <p role="status">Another workflow is running. Refresh when it finishes.</p>
                )}
                <Feedback task={task} />
                {editing && (
                  <WorkflowEditor
                    workflow={editing}
                    onClose={() => edit(undefined)}
                    onSave={(w) =>
                      task.run(
                        {
                          kind: 'edit',
                          id: w.id,
                          details: {
                            name: w.name,
                            description: w.description,
                            icon: w.icon!,
                            iconColor: w.iconColor!,
                          },
                        },
                        refresh,
                      )
                    }
                  />
                )}
                <div className="catalog">
                  {cards.map((card) => (
                    <article key={card.project} className="workflow saved-workflow">
                      <WorkflowIcon workflow={presentation(card)} />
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
                        aria-label={'Edit ' + card.name}
                        disabled={pending || busy}
                        onClick={() => edit(presentation(card))}
                      >
                        <Pencil size={16} />
                      </Button>
                      <Button
                        disabled={busy || pending || catalog.data?.busy}
                        aria-label={'Run ' + card.name}
                        onClick={() => select(card)}
                      >
                        Run <ChevronRight size={16} />
                      </Button>
                    </article>
                  ))}
                  {saved.map((c) => (
                    <article className="workflow saved-workflow" key={c.id}>
                      <WorkflowIcon workflow={presentation(c)} />
                      <div className="workflow-description">
                        <div className="workflow-name">
                          <h3>{c.name}</h3>
                          <span className="tag">Published</span>
                        </div>
                        <p>{c.description ?? c.conditions}</p>
                        <small>
                          {c.inputs.length} {c.inputs.length === 1 ? 'input' : 'inputs'} →{' '}
                          {c.outputs.length} {c.outputs.length === 1 ? 'output' : 'outputs'} · v
                          {c.version}
                        </small>
                      </div>
                      <Button
                        aria-label={'Edit ' + c.name}
                        disabled={pending || busy}
                        onClick={() => edit(presentation(c))}
                      >
                        <Pencil size={16} />
                      </Button>
                      <Button
                        disabled={busy || pending || catalog.data?.busy}
                        aria-label={'Run ' + c.name}
                        onClick={() => {
                          task.reset();
                          choose(c);
                        }}
                      >
                        Run <ChevronRight size={16} />
                      </Button>
                    </article>
                  ))}
                </div>
                {!count &&
                  (busy ? (
                    <p role="status">Loading workflows…</p>
                  ) : (
                    <div className="empty" role="status">
                      <FolderOpen size={24} />
                      <h3>{query.trim() ? 'No matching workflows' : 'No workflows available.'}</h3>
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
    </AppWindow>
  );
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <DesktopApp />
    </QueryClientProvider>
  </StrictMode>,
);
