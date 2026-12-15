import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { RailPreset } from './railSettings';

// Retained rows keep their DOM identity. Measure inside the list so the review
// viewport's fit transform never changes the distance travelled.
export function useRailMotion(
  list: RefObject<HTMLOListElement | null>,
  preset: RailPreset,
  eventKey: string,
  expanded: boolean,
) {
  const last = useRef(new Map<HTMLElement, number>());
  useLayoutEffect(() => {
    const container = list.current;
    if (!container) return;
    const before = last.current;
    const rows = Array.from(container.querySelectorAll<HTMLElement>('li[data-phase]'));
    last.current = new Map(rows.map((row) => [row, row.offsetTop]));
    if (!expanded || !before.size || window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      return;
    const current = rows.find((row) => row.dataset.phase === 'current');
    if (!current || before.has(current)) return;
    const animations: Animation[] = [];
    const easing = 'cubic-bezier(.22,.75,.22,1)';
    for (const row of rows) {
      const previous = before.get(row);
      if (previous === undefined || row.dataset.phase !== 'past') continue;
      const shift = previous - row.offsetTop;
      if (preset === 'lift' && shift > 0) {
        animations.push(
          row.animate(
            [{ transform: 'translateY(' + shift + 'px)' }, { transform: 'translateY(0)' }],
            { duration: 320, easing },
          ),
        );
      } else if (preset === 'fade' && shift > 0) {
        animations.push(
          row.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 420, easing }),
        );
      }
    }
    if (preset === 'lift') {
      animations.push(
        current.animate(
          [
            { opacity: 0, transform: 'translateY(0.85rem)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 290, delay: animations.length ? 300 : 80, easing, fill: 'backwards' },
        ),
      );
    }
    if (preset === 'trace') {
      const previous = current.previousElementSibling;
      const dot = current.querySelector('.activity-dot');
      if (previous && dot) {
        const distance = current.offsetTop - (previous as HTMLElement).offsetTop;
        animations.push(
          dot.animate([{ translate: '0 -' + distance + 'px' }, { translate: '0 0' }], {
            duration: 310,
            easing,
          }),
        );
      }
    }
    return () => animations.forEach((animation) => animation.cancel());
  }, [list, preset, eventKey, expanded]);
}
