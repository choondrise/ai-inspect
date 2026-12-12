import { Layers3, LoaderCircle, PanelLeftClose, PanelLeftOpen, Sparkles } from 'lucide-react';
import { useId, useRef, useState, type CSSProperties, type ComponentProps } from 'react';

import { DraftHistory } from './DraftHistory';
import type { Screen } from './model';

const minimum = 10.25;
const maximum = 19;
function clamp(value: number) {
  return Math.max(minimum, Math.min(maximum, Math.round(value * 4) / 4));
}

type Props = Omit<ComponentProps<typeof DraftHistory>, 'collapsed' | 'onExpand'> & {
  busy: boolean;
  navigate: (screen: Screen) => void;
};

// WAI-ARIA window splitter: https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/
export function WorkspaceSidebar({ busy, navigate, ...history }: Props) {
  const [width, setWidth] = useState(minimum);
  const [collapsed, setCollapsed] = useState(false);
  const drag = useRef({ x: 0, width: 0, scale: 1 });
  const toggle = useRef<HTMLButtonElement>(null);
  const id = useId();
  const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <nav
      id={id}
      className="app-nav"
      data-collapsed={collapsed}
      style={{ '--workspace-width': collapsed ? '4rem' : width + 'rem' } as CSSProperties}
      aria-label="AI Inspect workspace"
    >
      <div className="sidebar-heading">
        {!collapsed && <span className="nav-caption">Workspace</span>}
        <button
          type="button"
          ref={toggle}
          title={label}
          aria-label={label}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}
        >
          <ToggleIcon size={17} />
        </button>
      </div>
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
      <DraftHistory {...history} collapsed={collapsed} onExpand={() => setCollapsed(false)} />
      <div className="app-nav-footer" title="Demo server">
        <span className="status-dot" />
        <span className={collapsed ? 'sr-only' : undefined}>Demo server</span>
      </div>
      {!collapsed && (
        <div
          role="separator"
          aria-controls={id}
          aria-label="Resize workspace sidebar"
          aria-orientation="vertical"
          aria-valuemin={minimum}
          aria-valuemax={maximum}
          aria-valuenow={width}
          aria-valuetext={width + ' rem'}
          title="Drag to resize sidebar"
          className="workspace-splitter"
          tabIndex={0}
          onPointerDown={(event) => {
            if (event.button !== 0 || !event.isPrimary) return;
            const handle = event.currentTarget;
            drag.current = {
              x: event.clientX,
              width,
              scale: width / handle.parentElement!.getBoundingClientRect().width,
            };
            handle.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
            const start = drag.current;
            setWidth(clamp(start.width + (event.clientX - start.x) * start.scale));
          }}
          onKeyDown={(event) => {
            switch (event.key) {
              case 'ArrowRight':
                setWidth(clamp(width + 1));
                break;
              case 'ArrowLeft':
                setWidth(clamp(width - 1));
                break;
              case 'Home':
                setWidth(minimum);
                break;
              case 'End':
                setWidth(maximum);
                break;
              case 'Enter':
                toggle.current?.focus();
                setCollapsed(true);
                break;
              default:
                return;
            }
            event.preventDefault();
          }}
        />
      )}
    </nav>
  );
}
