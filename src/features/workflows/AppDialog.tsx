import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

const DialogHost = createContext<HTMLDivElement | null>(null);

export function AppWindow({
  children,
  className = 'app-preview',
}: {
  children: ReactNode;
  className?: string;
}) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  return (
    <div className={className} spellCheck={false}>
      <DialogHost value={host}>{children}</DialogHost>
      <div ref={setHost} />
    </div>
  );
}

const controls =
  'button:enabled,input:enabled:not([type="hidden"]),textarea:enabled,select:enabled,a[href]';

// https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
// Scope modality to the app. The review shell must remain usable while resizing.
export function AppDialog({
  children,
  className = '',
  label,
  description,
  onClose,
}: {
  children: ReactNode;
  className?: string;
  label: string;
  description?: string;
  onClose: () => void;
}) {
  const host = useContext(DialogHost);
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    const body = host?.parentElement?.querySelector<HTMLElement>('.window-body, .review-welcome');
    if (!dialog || !body) return;
    const trigger = document.activeElement;
    body.inert = true;
    dialog.querySelector<HTMLElement>(controls)?.focus({ preventScroll: true });
    dialog.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return () => {
      body.inert = false;
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus({ preventScroll: true });
    };
  }, [host]);
  if (!host) return null;
  return createPortal(
    <div className="app-backdrop">
      <dialog
        open
        className={'save-dialog ' + className}
        ref={ref}
        aria-labelledby={label}
        aria-describedby={description}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            onClose();
            return;
          }
          if (event.key !== 'Tab') return;
          const items = event.currentTarget.querySelectorAll<HTMLElement>(controls);
          const first = items[0],
            last = items[items.length - 1];
          if (event.shiftKey && event.target === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && event.target === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
      >
        {children}
      </dialog>
    </div>,
    host,
  );
}
