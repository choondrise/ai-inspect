import { useRef } from 'react';
import {
  contains,
  field,
  range,
  columnLabel,
  type FileName,
  type Picked,
  type Sheet,
} from './selection';

export type Props = {
  file: FileName;
  sheet: Sheet;
  changeSheet: (s: Sheet) => void;
  select: (p: Picked) => void;
  active: Picked | undefined;
  assigned: Picked[];
  review: boolean;
  processed: boolean;
};

export function Workbook({
  file,
  select: pick,
  sheet,
  changeSheet,
  active,
  assigned,
  review,
  data,
  sheetNames,
  changedCell,
  offset = 0,
  limit = data.length,
}: Props & {
  offset?: number;
  limit?: number;
  data: string[][];
  sheetNames: string[];
  changedCell: (x: number, y: number, v: string) => boolean;
}) {
  const select = (point: Picked) => pick({ ...point, file });
  const drag = useRef<Picked | null>(null);
  const columns = Math.max(1, ...data.map((r) => r.length));
  function cell(x: number, y: number, value: string) {
    const point = range(sheet, x, y);
    const isHere = (p: Picked) => contains(p, file, sheet, x, y);
    const changed = changedCell(x, y, value);
    const selected = !!active && isHere(active);
    return (
      <td key={x}>
        <button
          disabled={review}
          aria-label={point.label + ' ' + value}
          aria-pressed={selected}
          data-assigned={changed || assigned.some(isHere)}
          onMouseDown={(e) => {
            if (e.button === 0) {
              drag.current =
                e.shiftKey && active?.file === file && active.sheet === sheet ? active : point;
            }
          }}
          onMouseUp={(e) => {
            const start = drag.current;
            if (start && e.button === 0 && (start.x !== x || start.y !== y) && !e.shiftKey)
              select(range(sheet, start.x, start.y, x, y));
            drag.current = null;
          }}
          onClick={(e) =>
            select(
              e.shiftKey && active?.file === file && active.sheet === sheet
                ? range(sheet, active.x, active.y, x, y)
                : point,
            )
          }
        >
          {value}
        </button>
      </td>
    );
  }
  return (
    <div className="vp-book">
      <div className="vp-scroll" tabIndex={0} role="region" aria-label="Worksheet">
        <table>
          <thead>
            <tr>
              <th aria-label="Row" />
              {Array.from({ length: columns }, (_, i) => columnLabel(i)).map((letter, i) => (
                <th key={letter}>
                  <button
                    disabled={review}
                    aria-label={'Column ' + letter}
                    onClick={() => select(range(sheet, i, 0, i, data.length - 1))}
                  >
                    {letter}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.slice(offset, offset + limit).map((row, local) => {
              const y = local + offset;
              return (
                <tr key={y}>
                  <th>
                    <button
                      disabled={review}
                      aria-label={'Row ' + (y + 1)}
                      onClick={() => select(range(sheet, 0, y, columns - 1, y))}
                    >
                      {y + 1}
                    </button>
                  </th>
                  {Array.from({ length: columns }, (_, x) => cell(x, y, row[x] ?? ''))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="vp-tabs">
        {sheetNames.map((s) => (
          <button key={s} aria-pressed={sheet === s} onClick={() => changeSheet(s)}>
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

export function WordField({
  file,
  select,
  active,
  assigned,
  review,
  y,
  text,
  changed = false,
}: Pick<Props, 'file' | 'select' | 'active' | 'assigned' | 'review'> & {
  y: number;
  text: string;
  changed?: boolean;
}) {
  const current = active?.file === file && active.y === y ? active : undefined;
  const marks = assigned.filter((p) => p.file === file && p.y === y);
  const points = [
    ...new Set([
      0,
      text.length,
      ...marks.flatMap((p) => [p.x, p.endX]),
      ...(current ? [current.x, current.endX] : []),
    ]),
  ].sort((a, b) => a - b);
  const whole = () => select(field(file, text, y));
  return (
    <span
      className="vp-field"
      role={review ? undefined : 'button'}
      tabIndex={review ? undefined : 0}
      onKeyDown={(e) => {
        if (!review && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          whole();
        }
      }}
      onClick={(e) => {
        if (review) return;
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed) {
          whole();
          return;
        }
        const r = selection.getRangeAt(0);
        if (!e.currentTarget.contains(r.commonAncestorContainer)) return;
        const before = r.cloneRange();
        before.selectNodeContents(e.currentTarget);
        before.setEnd(r.startContainer, r.startOffset);
        select(field(file, r.toString(), y, before.toString().length));
        selection.removeAllRanges();
      }}
    >
      {points.slice(0, -1).map((a, i) => (
        <span
          key={a}
          data-assigned={changed || marks.some((p) => a >= p.x && a < p.endX)}
          data-picked={!!current && a >= current.x && a < current.endX}
        >
          {text.slice(a, points[i + 1])}
        </span>
      ))}
    </span>
  );
}
