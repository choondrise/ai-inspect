import { ScanLine, Layers3, LoaderCircle, Sparkles, Settings } from 'lucide-react';
import type { ComponentProps } from 'react';
import { useLanguage } from '../../shared/language';
import { Sidebar } from '../../shared/Sidebar';
import { DraftHistory } from './DraftHistory';
import type { Screen } from './model';

type Props = Omit<ComponentProps<typeof DraftHistory>, 'collapsed' | 'onExpand'> & {
  visual?: boolean;
  busy: boolean;
  settings: boolean;
  connection?: { label: string; tone: string; locked: boolean; authoring: boolean };
  navigate: (screen: Screen) => void;
};

export function WorkspaceSidebar({
  visual,
  busy,
  navigate,
  settings,
  connection,
  ...history
}: Props) {
  const { t, locale } = useLanguage();
  const server = connection?.label ?? (locale === 'hr' ? 'Probni poslužitelj' : 'Demo server');
  const visualTitle = locale === 'hr' ? 'Vizualna obrada' : 'Visual processing';
  const enabled = connection?.authoring ?? true;
  return (
    <Sidebar>
      {(collapsed, expand) => (
        <>
          <button
            type="button"
            disabled={connection?.locked}
            data-tour="workflows"
            aria-label={t('Workflows')}
            title={collapsed ? t('Workflows') : undefined}
            aria-current={!visual && !settings && !history.active ? 'page' : undefined}
            onClick={() => navigate('catalog')}
          >
            <Layers3 size={17} />
            {!collapsed && t('Workflows')}
          </button>
          <button
            type="button"
            disabled={!enabled || connection?.locked}
            data-tour="authoring"
            aria-label={t('Authoring')}
            title={
              !enabled
                ? t('Connect to a server with authoring support')
                : collapsed
                  ? t('Authoring')
                  : undefined
            }
            aria-current={history.active ? 'page' : undefined}
            onClick={() => navigate('chat')}
          >
            {!(busy && collapsed) && <Sparkles size={17} />}
            {!collapsed && t('Authoring')}
            {busy && <LoaderCircle className="spinner" size={15} aria-hidden="true" />}
          </button>
          {visual !== undefined && (
            <button
              type="button"
              aria-current={visual ? 'page' : undefined}
              disabled={!enabled || connection?.locked}
              aria-label={visualTitle}
              title={collapsed ? visualTitle : undefined}
              onClick={() => navigate('visual')}
            >
              <ScanLine size={17} />
              {!collapsed && visualTitle}
            </button>
          )}
          {enabled && (
            <div className="live-history" inert={connection?.locked}>
              <DraftHistory {...history} collapsed={collapsed} onExpand={expand} />
            </div>
          )}
          <button
            type="button"
            className="settings-nav"
            disabled={connection?.locked}
            data-tour="settings"
            aria-label={t('Settings')}
            title={collapsed ? t('Settings') : undefined}
            aria-current={settings ? 'page' : undefined}
            onClick={() => navigate('settings')}
          >
            <Settings size={17} />
            {!collapsed && t('Settings')}
          </button>
          <div className="app-nav-footer" role="status" title={server}>
            <span className="status-dot" data-state={connection?.tone} />
            <span className={collapsed ? 'sr-only' : undefined}>{server}</span>
          </div>
        </>
      )}
    </Sidebar>
  );
}
