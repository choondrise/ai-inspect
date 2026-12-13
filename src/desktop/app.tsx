import { LanguageProvider } from './LanguageProvider';
import { useLanguage } from '../shared/language';
import { AppWindow } from '../features/workflows/AppDialog';
import { DraftHistory } from '../features/workflows/DraftHistory';
import { hasContent } from '../features/workflows/drafts';
import { WorkflowEditor, WorkflowIcon } from '../features/workflows/WorkflowEditor';
import type { Workflow } from '../features/workflows/model';
import type { SavedCard } from './workflow';
import { Author, blank, type Conversation } from './Author';
import { Preferences, Setup } from './Preferences';
import { useConnection } from './useConnection';
import { Account, type AccountAccess } from './Account';
import { RunCustom } from './RunCustom';
import { useOperation } from './useOperation';
import { Feedback } from './Results';
import { QueryClient, QueryClientProvider, useIsMutating } from '@tanstack/react-query';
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
} from 'lucide-react';
import { Button } from '../shared/ui';
import { Sidebar } from '../shared/Sidebar';
import { Report } from './Report';
import type { Card, Project, Reply } from './contract';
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
  const { t, countLabel } = useLanguage();
  const [settings, showSettings] = useState(false);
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
    showSettings(false);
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
  const catalog = useConnection(() => {
    back();
    setDrafts([blank(++serial.current)]);
    remember({});
    search('');
  });
  const task = useOperation(catalog.observe);
  const { busy, error, label: connection, refresh } = catalog;
  const cards =
    catalog.data?.catalog?.filter((c) =>
      [c.name, c.description, c.source ?? t('Server')]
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
  function accountChanged(next: AccountAccess) {
    catalog.onAccess(next);
    if (next === 'ready' && task.loginRequired) task.reset();
  }
  function back() {
    select(undefined);
    choose(undefined);
    showAuthor(false);
    task.reset();
    showSettings(false);
  }
  return (
    <AppWindow className="desktop">
      <div className="window-body">
        <Sidebar>
          {(collapsed, expand) => (
            <>
              <button
                type="button"
                aria-current={!author && !settings ? 'page' : undefined}
                aria-label={t('Workflows')}
                title={collapsed ? t('Workflows') : undefined}
                disabled={pending || busy}
                onClick={back}
              >
                <Layers3 size={17} />
                {!collapsed && t('Workflows')}
              </button>
              <button
                type="button"
                aria-label={t('Authoring')}
                title={enabled ? t('Authoring') : t('Connect to a server with authoring support')}
                disabled={!enabled || pending || busy}
                aria-current={author && !settings ? 'page' : undefined}
                onClick={() => (hasContent(draft) ? open(draft) : fresh())}
              >
                <Sparkles size={17} />
                {!collapsed && t('Authoring')}
              </button>
              {enabled && (
                <div className="live-history" inert={pending || busy}>
                  <DraftHistory
                    collapsed={collapsed}
                    onExpand={expand}
                    active={author && !settings}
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
              <button
                type="button"
                className="settings-nav"
                aria-label={t('Settings')}
                title={collapsed ? t('Settings') : undefined}
                aria-current={settings ? 'page' : undefined}
                disabled={busy || pending}
                onClick={() => showSettings(true)}
              >
                <Settings size={17} />
                {!collapsed && t('Settings')}
              </button>
              <div className="app-nav-footer" role="status" title={connection}>
                <span className="status-dot" data-state={catalog.tone} />
                <span className={collapsed ? 'sr-only' : undefined}>{connection}</span>
              </div>
            </>
          )}
        </Sidebar>
        {settings && (
          <Preferences
            {...catalog.setup}
            checked={catalog.checked}
            access={catalog.access}
            onAccess={accountChanged}
            back={() => showSettings(false)}
          />
        )}
        <div className="workspace-content" hidden={settings}>
          {author ? (
            <Author
              key={draft.id}
              task={task}
              signIn={
                catalog.data?.accountSupported && catalog.access === 'signedOut' ? (
                  <Account
                    disabled={busy || task.pending || !!catalog.data.busy}
                    onAccess={accountChanged}
                  />
                ) : null
              }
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
            <RunCustom
              restored={() => {
                back();
                refresh();
              }}
              supported={!!catalog.data?.repairSupported}
              onFix={(failed, files) =>
                open({
                  ...blank(++serial.current),
                  title: t('Fix with AI') + ' · ' + custom.name,
                  repair: { failed, files, card: custom },
                })
              }
              task={task}
              card={custom}
              back={back}
            />
          ) : active ? (
            <Report
              card={active}
              observe={catalog.observe}
              onFolder={(name) =>
                client.setQueryData<Reply>(
                  ['catalog'],
                  (current) =>
                    current
                      ? { ...current, folders: { ...current.folders, [active.project]: name } }
                      : current,
                  { updatedAt: catalog.checked },
                )
              }
              savedFolder={catalog.data?.folders?.[active.project] ?? ''}
              mode={methods[active.project] ?? 'files'}
              onMode={(mode) => remember({ ...methods, [active.project]: mode })}
              back={back}
            />
          ) : !catalog.data?.catalog || error ? (
            !catalog.data && busy ? (
              <main className="app-main" role="status">
                {t('Connecting…')}
              </main>
            ) : (
              <Setup {...catalog.setup} />
            )
          ) : (
            <main className="app-main">
              <div className="app-heading">
                <h2>{t('Workflows')}</h2>
              </div>
              <div className="catalog-tools">
                <label className="search">
                  <Search size={17} />
                  <input
                    aria-label={t('Search workflows')}
                    type="search"
                    placeholder={t('Search workflows')}
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                <div className="catalog-actions">
                  <span className="hint">{countLabel(count, 'workflow')}</span>
                  <Button
                    disabled={busy}
                    aria-label={t('Refresh workflows')}
                    title={t('Refresh workflows')}
                    className="button-icon"
                    onClick={refresh}
                  >
                    <RefreshCw size={17} className={busy ? 'spinner' : ''} />
                  </Button>
                  {enabled && (
                    <Button tone="primary" disabled={pending || busy} onClick={fresh}>
                      {t('New workflow')}
                    </Button>
                  )}
                </div>
              </div>
              {catalog.data?.busy && (
                <p role="status">{t('Another workflow is running. Refresh when it finishes.')}</p>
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
                        <span className="tag">{card.source ?? t('Server')}</span>
                      </div>
                      <p>{card.description}</p>
                      <small>
                        Excel + Word → Word{card.version && <span> · v{card.version}</span>}
                      </small>
                    </div>
                    <Button
                      aria-label={t('Edit') + ' ' + card.name}
                      disabled={pending || busy}
                      onClick={() => edit(presentation(card))}
                    >
                      <Pencil size={16} />
                    </Button>
                    <Button
                      disabled={busy || pending || catalog.data?.busy}
                      aria-label={t('Run') + ' ' + card.name}
                      onClick={() => select(card)}
                    >
                      {t('Run')} <ChevronRight size={16} />
                    </Button>
                  </article>
                ))}
                {saved.map((c) => (
                  <article className="workflow saved-workflow" key={c.id}>
                    <WorkflowIcon workflow={presentation(c)} />
                    <div className="workflow-description">
                      <div className="workflow-name">
                        <h3>{c.name}</h3>
                        <span className="tag">{t('Published')}</span>
                      </div>
                      <p>{c.description ?? c.conditions}</p>
                      <small>
                        {countLabel(c.inputs.length, 'input')} →{' '}
                        {countLabel(c.outputs.length, 'output')} · v{c.version}
                      </small>
                    </div>
                    <Button
                      aria-label={t('Edit') + ' ' + c.name}
                      title={catalog.data?.metadataSupported ? undefined : t('Update required')}
                      disabled={pending || busy || !catalog.data?.metadataSupported}
                      onClick={() => edit(presentation(c))}
                    >
                      <Pencil size={16} />
                    </Button>
                    <Button
                      disabled={busy || pending || catalog.data?.busy}
                      aria-label={t('Run') + ' ' + c.name}
                      onClick={() => {
                        task.reset();
                        choose(c);
                      }}
                    >
                      {t('Run')} <ChevronRight size={16} />
                    </Button>
                  </article>
                ))}
              </div>
              {!count &&
                (busy ? (
                  <p role="status">{t('Loading workflows…')}</p>
                ) : (
                  <div className="empty" role="status">
                    <FolderOpen size={24} />
                    <h3>
                      {query.trim() ? t('No matching workflows') : t('No workflows available.')}
                    </h3>
                    {query.trim() && (
                      <>
                        <p>{t('Try a different search.')}</p>
                        <Button onClick={() => search('')}>{t('Clear search')}</Button>
                      </>
                    )}
                  </div>
                ))}
            </main>
          )}
        </div>
      </div>
      <footer className="app-footer">
        <span>AI Inspect · v{__APP_VERSION__}</span>
        <span lang="en">Powered by "Code Inspect" Intelligence</span>
      </footer>
    </AppWindow>
  );
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <LanguageProvider>
        <DesktopApp />
      </LanguageProvider>
    </QueryClientProvider>
  </StrictMode>,
);
