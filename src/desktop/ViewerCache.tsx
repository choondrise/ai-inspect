import {
  useState,
  useEffect,
  useCallback,
  useLayoutEffect,
  useRef,
  type ComponentProps,
} from 'react';
import { useLanguage } from '../shared/language';
import { Button } from '../shared/ui';
import { VisualDocument, type ViewerPosition } from './VisualDocument';
import type { Doc } from './visualPlan';
import { idleCandidate, recentViewers } from './viewerPolicy';

type Viewer = ComponentProps<typeof VisualDocument>;
type Slot = Viewer['doc'] & { position: ViewerPosition };
type Props = Omit<Viewer, 'doc' | 'visible' | 'position' | 'file'> & {
  doc: Doc;
  docs: Doc[];
  originals: Doc[];
  levels: Map<string, number>;
  positions: WeakMap<Doc, ViewerPosition>;
  canWarm: boolean;
};
async function load(doc: Doc, positions: Props['positions']) {
  const { preview, memoryPressure } = await window.inspect.workflow({
    operation: { kind: 'visualPreview', id: doc.id },
  });
  if (!preview || preview.format !== doc.format) throw new Error('Missing local preview');
  const position = positions.get(doc) ?? {};
  positions.set(doc, position);
  return { slot: { ...doc, data: preview, position }, pressure: !!memoryPressure };
}
export function ViewerCache({
  doc,
  docs,
  originals,
  levels,
  positions,
  canWarm,
  onDisplayed,
  ...props
}: Props) {
  const hr = useLanguage().locale === 'hr';
  const [slots, setSlots] = useState<Slot[]>([]);
  const [failed, setFailed] = useState('');
  const [pressure, setPressure] = useState(false);
  const [shown, setShown] = useState('');
  const host = useRef<HTMLDivElement>(null);
  const current = slots.find((s) => s.id === doc.id);
  const displayed = useCallback(
    (id: string, ok: boolean) => {
      if (id !== doc.id) return;
      setShown(ok ? id : '');
      onDisplayed?.(id, ok);
    },
    [doc.id, onDisplayed],
  );

  useLayoutEffect(() => {
    // Remove discarded views and refresh recency without reopening the document.
    setSlots((old) => {
      const valid = old.filter(
        (s) => docs.some((d) => d.id === s.id) || originals.some((d) => d.id === s.id),
      );
      if (current && valid[0] !== current) return recentViewers(current, valid, pressure);
      return valid.length === old.length ? old : valid;
    });
  }, [docs, originals, current, pressure]);
  useEffect(() => {
    if (current || failed === doc.id) return;
    let cancelled = false;
    void load(doc, positions)
      .then(({ slot, pressure }) => {
        if (cancelled) return;
        setPressure(pressure);
        setSlots((old) => recentViewers(slot, old, pressure));
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(doc.id);
          displayed(doc.id, false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [doc, current, positions, failed, displayed]);
  useEffect(() => {
    if (!canWarm || pressure || shown !== doc.id || props.review) return;
    const candidate = idleCandidate(docs, doc, slots);
    if (!candidate) return;
    let cancelled = false;
    const idle = window.requestIdleCallback(() => {
      if (!host.current?.getClientRects().length || document.hidden) return;
      void load(candidate, positions)
        .then(({ slot, pressure }) => {
          if (cancelled) return;
          if (pressure) {
            setPressure(true);
            setSlots((old) => old.filter((s) => s.id === doc.id));
          } else setSlots((old) => [...old, slot]);
        })
        .catch(() => {
          /* The foreground path retries and reports errors. */
        });
    });
    return () => {
      cancelled = true;
      window.cancelIdleCallback(idle);
    };
  }, [canWarm, pressure, shown, doc, docs, slots, positions, props.review]);
  return (
    <div ref={host} className="viewer-cache">
      {[...slots]
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((slot) => {
          const visible = slot === current;
          return (
            <div className="viewer-slot" key={slot.id} inert={!visible} aria-hidden={!visible}>
              <VisualDocument
                {...props}
                visible={visible}
                doc={slot}
                file={slot.name}
                percent={levels.get(slot.id) ?? 100}
                position={slot.position}
                onDisplayed={displayed}
              />
            </div>
          );
        })}
      {!current &&
        (failed === doc.id ? (
          <div role="alert">
            {hr ? 'Pregled nije dostupan.' : 'Preview unavailable.'}{' '}
            <Button onClick={() => setFailed('')}>{hr ? 'Pokušaj ponovno' : 'Retry'}</Button>
          </div>
        ) : (
          <p role="status">{hr ? 'Otvaranje pregleda…' : 'Opening preview…'}</p>
        ))}
    </div>
  );
}
