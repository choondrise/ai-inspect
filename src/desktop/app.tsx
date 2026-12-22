import '@syncfusion/ej2-fluent2-theme/styles/document-editor/index.css';
import '@syncfusion/ej2-fluent2-theme/styles/spreadsheet/index.css';
import { registerLicense } from '@syncfusion/ej2-base';
import { LanguageProvider } from './LanguageProvider';
import { useLanguage } from '../shared/language';
import { AppWindow } from '../features/workflows/AppDialog';
import { WorkspaceSidebar } from '../features/workflows/WorkspaceSidebar';
import { Walkthrough } from '../features/workflows/TourPlayer';
import { approvedLayouts } from '../features/workflows/model';
import { LiveVisual } from './LiveVisual';
import { LiveCatalog } from './LiveCatalog';
import { hasContent } from '../features/workflows/drafts';
import type { SavedCard } from './workflow';
import { Author, blank, type Conversation } from './Author';
import { Preferences, Setup } from './Preferences';
import { useConnection } from './useConnection';
import { Account, type AccountAccess } from './Account';
import { RunCustom } from './RunCustom';
import { useOperation } from './useOperation';

import { QueryClient, QueryClientProvider, useIsMutating } from '@tanstack/react-query';
import { StrictMode, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Report } from './Report';
import type { Card, Reply } from './contract';
import '../app/styles.css';
import './desktop.css';

declare const __SYNCFUSION_KEY__: string;
if (__SYNCFUSION_KEY__) registerLicense(__SYNCFUSION_KEY__);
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
  const { t } = useLanguage();
  const [settings, showSettings] = useState(false);
  const [session, setSession] = useState(0);
  const [visual, showVisual] = useState(false);
  const [author, showAuthor] = useState(false);
  const [custom, choose] = useState<SavedCard>();
  const [tour, showTour] = useState(false);
  const [drafts, setDrafts] = useState<Conversation[]>([blank(0)]);
  const serial = useRef(0);
  const draft = drafts[0]!;
  function open(next: Conversation) {
    if (task.pending) return;
    select(undefined);
    choose(undefined);
    task.reset();
    showSettings(false);
    showVisual(false);
    showAuthor(true);
    setDrafts([next, ...drafts.filter((d) => d.id !== next.id && hasContent(d))]);
  }
  function fresh() {
    open(blank(++serial.current));
  }

  const [active, select] = useState<Card>();
  const [query, search] = useState('');
  const [methods, remember] = useState<Partial<Record<string, 'files' | 'folder'>>>({});
  const pending = useIsMutating() > 0;
  const catalog = useConnection((first) => {
    if (first) showTour(true);
    newSession();
    back();
    setDrafts([blank(++serial.current)]);
    remember({});
    search('');
  });
  const task = useOperation(catalog.observe);
  const visualTask = useOperation(catalog.observe);
  function newSession() {
    visualTask.reset();
    setSession((id) => id + 1);
  }
  const { busy, error, label: connection, refresh } = catalog;
  const enabled = catalog.data?.authoring && !error;
  function accountChanged(next: AccountAccess) {
    catalog.onAccess(next);
    if (next === 'ready' && task.loginRequired) task.reset();
    if (next === 'ready' && visualTask.loginRequired) visualTask.reset();
  }
  function back() {
    select(undefined);
    choose(undefined);
    showVisual(false);
    showAuthor(false);
    task.reset();
    showSettings(false);
  }
  if (!catalog.data?.catalog && !settings && !active && !custom && !author && !visual) {
    return (
      <AppWindow className="desktop">
        {!catalog.data && busy ? (
          <main className="app-main" role="status">
            {t('Connecting…')}
          </main>
        ) : (
          <Setup {...catalog.setup} />
        )}
      </AppWindow>
    );
  }
  const preferences = (
    <Preferences
      {...catalog.setup}
      checked={catalog.checked}
      access={catalog.access}
      onAccess={accountChanged}
      back={() => showSettings(false)}
      onReplay={() => showTour(true)}
    />
  );
  return (
    <AppWindow className="desktop">
      {tour && (
        <div className="tour-host">
          <Walkthrough
            layouts={approvedLayouts}
            exit={() => {
              showTour(false);
              showSettings(false);
            }}
            settings={preferences}
          />
        </div>
      )}
      <div className="window-body" hidden={tour}>
        <WorkspaceSidebar
          {...(catalog.data?.visualPreviewSupported ? { visual: visual && !settings } : {})}
          settings={settings}
          active={author && !settings}
          busy={task.kind === 'chat' || task.kind === 'prepare'}
          connection={{
            label: connection,
            tone: catalog.tone,
            locked: pending || busy,
            authoring: !!enabled,
          }}
          navigate={(next) => {
            if (next === 'settings') showSettings(true);
            else if (next === 'visual') {
              if (!visual) {
                back();
                showVisual(true);
              } else showSettings(false);
            } else if (next === 'chat') {
              if (hasContent(draft)) open(draft);
              else fresh();
            } else back();
          }}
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
        {settings && !tour && preferences}
        <div className="workspace-content" hidden={settings}>
          <div className="workspace-content" hidden={!visual}>
            <LiveVisual
              key={session}
              newSession={newSession}
              task={visualTask}
              signIn={
                catalog.data?.accountSupported && catalog.access === 'signedOut' ? (
                  <Account
                    disabled={busy || visualTask.pending || !!catalog.data.busy}
                    onAccess={accountChanged}
                  />
                ) : null
              }
            />
          </div>
          {visual ? null : author ? (
            <Author
              trialCasesSupported={!!catalog.data?.trialCasesSupported}
              comparisonSupported={!!catalog.data?.comparisonSupported}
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
              mode={methods[custom.id] ?? 'files'}
              onMode={(mode) => remember({ ...methods, [custom.id]: mode })}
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
            <Setup {...catalog.setup} />
          ) : (
            <LiveCatalog
              data={catalog.data}
              query={query}
              search={search}
              task={task}
              busy={busy}
              pending={pending}
              refresh={refresh}
              fresh={fresh}
              select={select}
              choose={choose}
            />
          )}
        </div>
      </div>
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
