import { Minus, Plus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Button } from '../shared/ui';
import { useLanguage } from '../shared/language';
import type { Doc } from './visualPlan';

const min = 50;
const max = 250;
export type ZoomAction = 'in' | 'out' | 'reset';
export function usePreviewZoom(doc: Doc | undefined) {
  const [levels, setLevels] = useState<Map<string, number>>(() => new Map());
  const id = doc?.id;
  const zoom = useCallback(
    (action: ZoomAction) => {
      if (!id) return;
      setLevels((previous) => {
        const level = previous.get(id) ?? 100;
        const next =
          action === 'reset'
            ? 100
            : Math.max(min, Math.min(max, level + (action === 'in' ? 25 : -25)));
        if (next === level) return previous;
        const updated = new Map(previous);
        if (next === 100) updated.delete(id);
        else updated.set(id, next);
        return updated;
      });
    },
    [id],
  );
  return { levels, percent: id ? (levels.get(id) ?? 100) : 100, zoom };
}
type Zoom = ReturnType<typeof usePreviewZoom>;
export function ZoomControls({ percent, zoom }: Zoom) {
  const hr = useLanguage().locale === 'hr';
  const reset = hr ? 'Vrati na 100%' : 'Reset zoom to 100%';
  return (
    <div className="visual-zoom" role="group" aria-label={hr ? 'Zumiranje' : 'Zoom'}>
      <Button
        tone="quiet"
        aria-label={hr ? 'Smanji' : 'Zoom out'}
        disabled={percent === min}
        onClick={() => zoom('out')}
      >
        <Minus size={16} />
      </Button>
      <Button tone="quiet" title={reset} aria-label={reset} onClick={() => zoom('reset')}>
        {percent}%
      </Button>
      <Button
        tone="quiet"
        aria-label={hr ? 'Povećaj' : 'Zoom in'}
        disabled={percent === max}
        onClick={() => zoom('in')}
      >
        <Plus size={16} />
      </Button>
    </div>
  );
}

type ScrollSurfaces = { horizontal: HTMLElement; vertical: HTMLElement; scale: number };
export function usePreviewGestures(
  host: RefObject<HTMLDivElement | null>,
  zoom: Zoom['zoom'],
  surfaces: () => ScrollSurfaces | undefined,
) {
  const drag = useRef<
    | (ScrollSurfaces & { pointer: number; x: number; y: number; left: number; top: number })
    | undefined
  >(undefined);
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    let delta = 0,
      last = 0;
    function wheel(event: WheelEvent) {
      if (!(event.ctrlKey || event.metaKey) || !event.deltaY) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.timeStamp - last > 180 || Math.sign(delta) !== Math.sign(event.deltaY)) delta = 0;
      last = event.timeStamp;
      delta += event.deltaY * (event.deltaMode === 0 ? 1 : 40);
      if (Math.abs(delta) < 30) return;
      zoom(delta < 0 ? 'in' : 'out');
      delta = 0;
    }
    function clear() {
      drag.current = undefined;
      node?.removeAttribute('data-panning');
    }
    node.addEventListener('wheel', wheel, { capture: true, passive: false });
    window.addEventListener('blur', clear);
    return () => {
      node.removeEventListener('wheel', wheel, true);
      window.removeEventListener('blur', clear);
      clear();
    };
  }, [host, zoom]);
  return {
    onPointerDownCapture(event: React.PointerEvent<HTMLDivElement>) {
      if (event.button !== 1) return;
      event.preventDefault();
      event.stopPropagation();
      const pane = surfaces();
      if (!pane) return;
      const node = event.currentTarget;
      node.setPointerCapture(event.pointerId);
      node.setAttribute('data-panning', 'true');
      drag.current = {
        ...pane,
        pointer: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        left: pane.horizontal.scrollLeft,
        top: pane.vertical.scrollTop,
      };
    },
    onPointerMoveCapture(event: React.PointerEvent<HTMLDivElement>) {
      const pan = drag.current;
      if (!pan || pan.pointer !== event.pointerId) return;
      event.preventDefault();
      event.stopPropagation();
      pan.horizontal.scrollLeft = pan.left + (pan.x - event.clientX) / pan.scale;
      pan.vertical.scrollTop = pan.top + (pan.y - event.clientY) / pan.scale;
    },
    onLostPointerCapture(event: React.PointerEvent<HTMLDivElement>) {
      if (drag.current?.pointer !== event.pointerId) return;
      drag.current = undefined;
      event.currentTarget.removeAttribute('data-panning');
    },
    onAuxClickCapture(event: React.MouseEvent<HTMLDivElement>) {
      if (event.button === 1) event.preventDefault();
    },
  };
}
