import { useRailMotion } from './useRailMotion';
import type { RailPreset } from './railSettings';
import { Check, ChevronDown, Clock3, Server, Sparkles } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useLanguage } from './language';
import './activity-feedback.css';

type ActivityUpdate = { id?: number; at: number; text: string; title: string };
export type ActivityTimeline = {
  done: boolean;
  source: 'server' | 'codex';
  current: ActivityUpdate;
  history: readonly ActivityUpdate[];
  upcoming: readonly string[];
};
type ActivityProps = {
  preset: RailPreset;
  seconds: number;
  timeline: ActivityTimeline;
  inline: boolean;
};
function elapsed(value: number) {
  return [Math.floor(value / 60), value % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
}

export function ActivityFeedback({ preset, seconds, timeline, inline }: ActivityProps) {
  const hr = useLanguage().locale === 'hr';
  const { done, source, current, history, upcoming } = timeline;
  const server = source === 'server';
  const Icon = done ? Check : server ? Server : Sparkles;
  const initialized = useRef(false);
  const [expanded, setExpanded] = useState(true);
  const listId = useId();
  const list = useRef<HTMLOListElement>(null);
  const active = useRef<HTMLLIElement>(null);
  const follow = useRef(true);
  useRailMotion(list, preset, String(current.id ?? current.title + current.at), expanded);
  const label = hr ? 'Tijek obrade' : 'Activity';
  const toggle = expanded
    ? hr
      ? 'Sažmi prikaz'
      : 'Collapse activity'
    : hr
      ? 'Proširi prikaz'
      : 'Expand activity';
  useLayoutEffect(() => {
    const container = list.current;
    const row = active.current;
    if (!container || !row || !expanded || !follow.current) return;
    const behavior =
      initialized.current &&
      preset !== 'fade' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'smooth'
        : 'instant';
    initialized.current = true;
    if (inline) {
      row.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior,
      });
      return;
    }
    container.scrollTo({
      top: row.offsetTop - (container.clientHeight - row.offsetHeight) / 2,
      behavior,
    });
  }, [current.at, current.id, expanded, inline, preset, done]);
  useLayoutEffect(() => {
    const container = list.current;
    if (!container || inline) return;
    const observer = new ResizeObserver(() => {
      const row = active.current;
      if (
        row &&
        expanded &&
        follow.current &&
        row.offsetTop + row.offsetHeight > container.scrollTop + container.clientHeight
      ) {
        container.scrollTop = row.offsetTop - (container.clientHeight - row.offsetHeight) / 2;
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [expanded, inline]);
  return (
    <section
      className="activity"
      data-preset={preset}
      data-done={done}
      data-inline={inline}
      aria-label={label}
    >
      <div className="activity-header">
        <Icon className="activity-symbol" size={17} aria-hidden="true" />
        <strong>{server ? (hr ? 'Poslužitelj' : 'Server') : 'Codex'}</strong>
        <span
          className="activity-clock"
          role="timer"
          aria-label={hr ? 'Proteklo vrijeme' : 'Elapsed time'}
        >
          <Clock3 size={14} aria-hidden="true" />
          {elapsed(seconds)}
        </span>
        {done && <b className="activity-complete">{hr ? 'Gotovo' : 'Done'}</b>}
        <button
          type="button"
          className="activity-toggle"
          aria-label={toggle}
          title={toggle}
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => {
            follow.current = true;
            setExpanded(!expanded);
          }}
        >
          <ChevronDown size={18} aria-hidden="true" />
        </button>
      </div>
      <ol
        ref={list}
        id={listId}
        className="activity-list"
        aria-label={label}
        tabIndex={inline || !expanded ? undefined : 0}
        onScroll={(event) => {
          const row = active.current;
          const node = event.currentTarget;
          if (row) follow.current = row.offsetTop < node.scrollTop + node.clientHeight;
        }}
      >
        {[...(expanded ? history : []), current].map((event) => {
          const now = event === current;
          return (
            <li
              key={event.id ?? event.title + event.at}
              ref={now ? active : undefined}
              aria-current={now ? 'step' : undefined}
              data-phase={now ? 'current' : 'past'}
            >
              <span className="activity-dot" aria-hidden="true">
                {now && done && <Check size={12} strokeWidth={3} />}
              </span>
              <div
                className="activity-entry"
                role={now ? 'status' : undefined}
                aria-atomic={now || undefined}
              >
                <div className="activity-head">
                  <strong>{event.title}</strong>
                  <span>{elapsed(event.at)}</span>
                </div>
                <p>{event.text}</p>
              </div>
            </li>
          );
        })}
        {expanded &&
          upcoming.map((step) => (
            <li key={step} data-phase="planned">
              <span className="activity-dot" aria-hidden="true"></span>
              <div className="activity-entry">{step}</div>
            </li>
          ))}
      </ol>
      {expanded && upcoming.length > 0 && (
        <small className="activity-key">
          <span aria-hidden="true" />
          {hr ? 'Planirani koraci mogu se promijeniti' : 'Planned steps may change'}
        </small>
      )}
    </section>
  );
}
