import { Workbook, WordField, type Props } from '../features/workflows/visual/Content';
import type { Doc } from './visualPlan';
import { Button } from '../shared/ui';
import { useLanguage } from '../shared/language';

export function VisualDocument({
  doc,
  original,
  offset,
  move,
  ...props
}: Props & { doc: Doc; original: Doc | undefined; offset: number; move: (n: number) => void }) {
  const { data } = doc;
  const hr = useLanguage().locale === 'hr';
  const previous = original?.data;
  const sheet =
    data.kind === 'excel'
      ? (data.sheets.find((s) => s.name === props.sheet) ?? data.sheets[0])
      : undefined;
  const prior =
    previous?.kind === 'excel' ? previous.sheets.find((s) => s.name === sheet?.name) : undefined;
  const total = data.kind === 'word' ? data.blocks.length : (sheet?.rows.length ?? 0);
  const limit = 100;
  const start = Math.floor(offset / limit) * limit;
  return (
    <>
      {data.kind === 'word' ? (
        <div className="vp-scroll vp-paper" role="region" aria-label={doc.name} tabIndex={0}>
          <article>
            {data.blocks.slice(start, start + limit).map((b, i) => (
              <p key={b.location} title={b.location} className="visual-paragraph">
                <WordField
                  {...props}
                  text={b.text}
                  y={start + i}
                  changed={previous?.kind === 'word' && previous.blocks[start + i]?.text !== b.text}
                />
              </p>
            ))}
          </article>
        </div>
      ) : (
        sheet && (
          <Workbook
            {...props}
            sheet={sheet.name}
            data={sheet.rows}
            offset={start}
            limit={limit}
            sheetNames={data.sheets.map((s) => s.name)}
            changedCell={(x, y, v) => !!prior && prior.rows[y]?.[x] !== v}
          />
        )
      )}
      {total > limit && (
        <div className="vp-top">
          <Button disabled={!start} onClick={() => move(start - limit)}>
            {hr ? 'Prethodno' : 'Previous'}
          </Button>
          {start + 1} - {Math.min(start + limit, total)} / {total}
          <Button disabled={start + limit >= total} onClick={() => move(start + limit)}>
            {hr ? 'Sljedeće' : 'Next'}
          </Button>
        </div>
      )}
    </>
  );
}
