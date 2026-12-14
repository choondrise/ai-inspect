import { useLanguage } from '../../shared/language';
import { ArrowLeft, ArrowRight, Check, ChevronsRight, Sparkles } from 'lucide-react';
import { useId, useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { Button } from '../../shared/ui';
import './spotlight.css';

type SpotlightProps = {
  target: string;
  section: string;
  title: string;
  body: string;
  index: number;
  total: number;
  layout: 'light' | 'dark';
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
};

type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

function cardPosition(area: Box, focus: Box, card: DOMRect, skip: Box, gap: number) {
  const x = (Math.max(area.left, focus.left) + Math.min(area.right, focus.right)) / 2;
  const y = (Math.max(area.top, focus.top) + Math.min(area.bottom, focus.bottom)) / 2;
  const { width, height } = card;
  const left = x - width / 2;
  const top = y - height / 2;
  const choices = [
    { arrow: 'left', left: focus.right + gap, top },
    { arrow: 'right', left: focus.left - width - gap, top },
    { arrow: 'top', left, top: focus.bottom + gap },
    { arrow: 'bottom', left, top: focus.top - height - gap },
  ];
  // On small previews prefer the least overlap and keep the controls reachable.
  const positions = choices.map((choice) => {
    let cx = clamp(choice.left, area.left, area.right - width);
    let cy = clamp(choice.top, area.top, area.bottom - height);
    if (cx + width + gap > skip.left && cy + height + gap > skip.top && cy < skip.bottom + gap) {
      if (skip.left - width - gap >= area.left) cx = skip.left - width - gap;
      else if (skip.top - height - gap >= area.top) cy = skip.top - height - gap;
    }
    const distance = Math.abs(cx - choice.left) + Math.abs(cy - choice.top);
    const overlapX = Math.min(cx + width, focus.right) - Math.max(cx, focus.left);
    const overlapY = Math.min(cy + height, focus.bottom) - Math.max(cy, focus.top);
    const overlap = Math.max(0, overlapX + gap) * Math.max(0, overlapY + gap);
    const arrow = overlapX > -gap + 1 && overlapY > -gap + 1 ? 'none' : choice.arrow;
    const horizontal = arrow === 'left' || arrow === 'right';
    const offset = horizontal
      ? clamp(y - cy, gap, height - gap) / height
      : clamp(x - cx, gap, width - gap) / width;
    return { left: cx, top: cy, arrow, offset, score: distance + overlap };
  });
  return positions.reduce((best, next) => (next.score < best.score ? next : best));
}

// Work in viewport coordinates, then convert to percentages so CSS zoom on the
// preview doesn't shift the cutout or shrink the guide below a readable size.
function position(overlay: HTMLElement, target: HTMLElement, stage: HTMLElement) {
  const root = overlay.getBoundingClientRect();
  if (!root.width || !root.height) return;
  const frame = stage.getBoundingClientRect();
  const bounds = {
    left: Math.max(root.left, frame.left + stage.clientLeft),
    top: Math.max(root.top, frame.top + stage.clientTop),
    right: Math.min(root.right, frame.left + stage.clientLeft + stage.clientWidth),
    bottom: Math.min(root.bottom, frame.top + stage.clientTop + stage.clientHeight),
  };
  const zoom = root.width / overlay.offsetWidth;
  const width = bounds.right - bounds.left;
  const height = bounds.bottom - bounds.top;
  const rect = target.getBoundingClientRect();
  const aboveOrBelow = Math.max(rect.top - bounds.top, bounds.bottom - rect.bottom);
  const beside = Math.max(rect.left - bounds.left, bounds.right - rect.right);
  const compact = height < 360 || (aboveOrBelow < 260 && beside < 410);
  const floor = Math.min(0.63, width / 530, height / 420);
  const room = Math.max(aboveOrBelow / (compact ? 220 : 280), beside / 440);
  const scale = clamp(Math.min(height / 560, width / 490, room), floor, 1);
  const gap = 16 * scale;
  const focus = overlay.querySelector<HTMLElement>('.tour-focus')!;
  const card = overlay.querySelector<HTMLElement>('.tour-card')!;
  const skip = overlay.querySelector<HTMLElement>('.tour-skip')!;
  overlay.style.setProperty('--tour-scale', String(scale / zoom));
  overlay.style.setProperty('--tour-width', (width - gap * 2) / scale + 'px');
  overlay.toggleAttribute('data-compact', compact);
  const move = (item: HTMLElement, left: number, top: number) => {
    item.style.left = ((left - root.left) / root.width) * 100 + '%';
    item.style.top = ((top - root.top) / root.height) * 100 + '%';
  };
  const margin = 5 * zoom;
  move(focus, rect.left - margin, rect.top - margin);
  focus.style.width = ((rect.width + margin * 2) / root.width) * 100 + '%';
  focus.style.height = ((rect.height + margin * 2) / root.height) * 100 + '%';
  const halo = focus.getBoundingClientRect();
  const button = skip.getBoundingClientRect();
  const area = {
    left: bounds.left + gap,
    top: bounds.top + gap,
    right: bounds.right - gap,
    bottom: bounds.bottom - gap,
  };
  const skipLeft = area.right - button.width;
  const skipTop = area.bottom - button.height;
  const covered =
    halo.right + gap > skipLeft && halo.bottom + 2 > skipTop && halo.top < area.bottom;
  move(skip, skipLeft, covered ? Math.max(area.top, halo.top - gap - button.height) : skipTop);
  const placement = cardPosition(
    area,
    halo,
    card.getBoundingClientRect(),
    skip.getBoundingClientRect(),
    gap,
  );
  move(card, placement.left, placement.top);
  card.dataset.arrow = placement.arrow;
  card.style.setProperty('--tour-pointer', placement.offset * 100 + '%');
}

function reveal(target: HTMLElement, stage: HTMLElement) {
  target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  stage.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  const frame = stage.getBoundingClientRect();
  const rect = target.getBoundingClientRect();
  const edge = 14;
  const offset = (start: number, end: number, size: number) => {
    if (end - start + edge * 2 > size) return start - edge;
    return Math.min(0, start - edge) + Math.max(0, end + edge - size);
  };
  stage.scrollBy(
    offset(rect.left - frame.left, rect.right - frame.left, stage.clientWidth),
    offset(rect.top - frame.top, rect.bottom - frame.top, stage.clientHeight),
  );
}

function useSpotlight(selector: string, index: number) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const overlay = ref.current;
    const app = overlay?.parentElement;
    const stage = app?.closest<HTMLElement>('.preview-scroll') ?? app;
    const target = app?.querySelector<HTMLElement>(selector);
    if (!overlay || !app || !stage) return;
    overlay.querySelector<HTMLElement>('.tour-next')?.focus({ preventScroll: true });
    if (target) reveal(target, stage);
    const align = () => position(overlay, target ?? overlay, stage);
    align();
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(align);
    };
    const observer = new ResizeObserver(schedule);
    if (target) observer.observe(target);
    observer.observe(overlay.querySelector('.tour-card')!);
    const refit = () => {
      if (target && overlay.offsetWidth) reveal(target, stage);
      schedule();
    };
    const resize = new ResizeObserver(refit);
    resize.observe(overlay);
    resize.observe(stage);
    const scale = new MutationObserver(refit);
    if (app.parentElement)
      scale.observe(app.parentElement, { attributeFilter: ['class', 'style'] });
    stage.addEventListener('scroll', schedule, true);
    return () => {
      observer.disconnect();
      resize.disconnect();
      scale.disconnect();
      stage.removeEventListener('scroll', schedule, true);
      cancelAnimationFrame(frame);
    };
  }, [selector, index]);
  return ref;
}

// Window-scoped dialog following https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
export function Spotlight({
  target,
  section,
  title,
  body,
  index,
  total,
  layout,
  onBack,
  onNext,
  onSkip,
}: SpotlightProps) {
  const { locale, t } = useLanguage();
  const hr = locale === 'hr';
  const id = useId();
  const ref = useSpotlight(target, index);
  const last = index === total - 1;
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') onSkip();
    else if (event.key === 'ArrowRight') onNext();
    else if (event.key === 'ArrowLeft' && index > 0) onBack();
    else if (event.key === 'Tab') {
      const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled');
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && event.target === first) last?.focus({ preventScroll: true });
      else if (!event.shiftKey && event.target === last) first?.focus({ preventScroll: true });
      else return;
    } else return;
    event.preventDefault();
  }
  return (
    <div
      ref={ref}
      className="tour-overlay"
      lang={locale}
      role="dialog"
      aria-labelledby={id}
      aria-describedby={id + '-body'}
      onKeyDown={navigate}
      data-layout={layout}
    >
      <div className="tour-focus" aria-hidden="true" />
      <div className="tour-card">
        <div className="tour-copy" aria-live="polite" aria-atomic="true">
          <div className="tour-section">
            <Sparkles aria-hidden="true" size={17} />
            {section}
            <span>
              {index + 1} {t('of')} {total}
            </span>
          </div>
          <h2 id={id}>{title}</h2>
          <p id={id + '-body'}>{body}</p>
        </div>
        <div className="tour-actions">
          <div className="tour-meter" aria-hidden="true">
            <div style={{ width: ((index + 1) / total) * 100 + '%' }} />
          </div>
          {index > 0 && (
            <Button tone="quiet" onClick={onBack}>
              <ArrowLeft size={16} aria-hidden="true" />
              {t('Back')}
            </Button>
          )}
          <Button className="tour-next" tone="primary" onClick={onNext}>
            {last ? (
              <>
                {hr ? 'Završi' : 'Finish'} <Check aria-hidden="true" size={17} />
              </>
            ) : (
              <>
                {hr ? 'Dalje' : 'Next'} <ArrowRight aria-hidden="true" size={17} />
              </>
            )}
          </Button>
        </div>
      </div>
      <Button className="tour-skip" onClick={onSkip}>
        {hr ? 'Preskoči' : 'Skip'} <ChevronsRight size={17} aria-hidden="true" />
      </Button>
    </div>
  );
}
