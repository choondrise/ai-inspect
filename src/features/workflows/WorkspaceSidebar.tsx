import { Layers3, LoaderCircle, Sparkles } from 'lucide-react';
import type { ComponentProps } from 'react';
import { Sidebar } from '../../shared/Sidebar';
import { DraftHistory } from './DraftHistory';
import type { Screen } from './model';

type Props = Omit<ComponentProps<typeof DraftHistory>, 'collapsed' | 'onExpand'> & {
  busy: boolean;
  navigate: (screen: Screen) => void;
};

export function WorkspaceSidebar({ busy, navigate, ...history }: Props) {
  return (
    <Sidebar>
      {(collapsed, expand) => (
        <>
          {' '}
          <button
            type="button"
            aria-label="Workflows"
            title={collapsed ? 'Workflows' : undefined}
            aria-current={!history.active ? 'page' : undefined}
            onClick={() => navigate('catalog')}
          >
            <Layers3 size={17} />
            {!collapsed && 'Workflows'}
          </button>
          <button
            type="button"
            aria-label="Authoring"
            title={collapsed ? 'Authoring' : undefined}
            aria-current={history.active ? 'page' : undefined}
            onClick={() => navigate('chat')}
          >
            {!(busy && collapsed) && <Sparkles size={17} />}
            {!collapsed && 'Authoring'}
            {busy && <LoaderCircle className="spinner" size={15} aria-hidden="true" />}
          </button>
          <DraftHistory {...history} collapsed={collapsed} onExpand={expand} />
          <div className="app-nav-footer" title="Demo server">
            <span className="status-dot" />
            <span className={collapsed ? 'sr-only' : undefined}>Demo server</span>
          </div>
        </>
      )}
    </Sidebar>
  );
}
