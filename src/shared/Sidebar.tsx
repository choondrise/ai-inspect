import { useLanguage } from './language';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
const minimum = 10.25;
const maximum = 19;
function clamp(value: number) {
  return Math.max(minimum, Math.min(maximum, Math.round(value * 4) / 4));
}

export function Sidebar({
  children,
}: {
  children: (collapsed: boolean, expand: () => void) => ReactNode;
}) {
  const { t } = useLanguage();
  const [width, setWidth] = useState(minimum);
  const [collapsed, setCollapsed] = useState(false);
  const drag = useRef({ x: 0, width: 0, scale: 1 });
  const toggle = useRef<HTMLButtonElement>(null);
  const id = useId();
  const label = collapsed ? t('Expand sidebar') : t('Collapse sidebar');
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <nav
      id={id}
      className="app-nav"
      data-collapsed={collapsed}
      style={{ '--workspace-width': collapsed ? '4rem' : width + 'rem' } as CSSProperties}
      aria-label={t('AI Inspect workspace')}
    >
      <div className="sidebar-heading">
        {!collapsed && <span className="nav-caption">{t('Workspace')}</span>}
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
      {children(collapsed, () => setCollapsed(false))}
      {!collapsed && (
        <div
          role="separator"
          aria-controls={id}
          aria-label={t('Resize workspace sidebar')}
          aria-orientation="vertical"
          aria-valuemin={minimum}
          aria-valuemax={maximum}
          aria-valuenow={width}
          aria-valuetext={width + ' rem'}
          title={t('Drag to resize sidebar')}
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
