import { useLanguage } from '../../../shared/language';
import { useRef } from 'react';
export function Divider({ width, setWidth }: { width: number; setWidth: (n: number) => void }) {
  const hr = useLanguage().locale === 'hr';
  const drag = useRef({ x: 0, width, scale: 1 });
  const resize = (n: number) => setWidth(Math.min(480, Math.max(270, Math.round(n))));
  return (
    <button
      className="vp-grip"
      aria-label={hr ? 'Promijeni širinu uputa' : 'Resize instructions'}
      title={
        hr
          ? 'Povucite ili koristite strelice za promjenu širine'
          : 'Drag or use arrow keys to resize'
      }
      onPointerDown={(e) => {
        const el = e.currentTarget;
        drag.current = {
          width,
          x: e.clientX,
          scale: el.offsetWidth / el.getBoundingClientRect().width,
        };
        el.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          resize(drag.current.width + (drag.current.x - e.clientX) * drag.current.scale);
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
          resize(width + (e.key === 'ArrowLeft' ? 16 : -16));
      }}
      onClick={(e) => {
        if (!e.detail) resize(width === 330 ? 400 : 330);
      }}
    />
  );
}
