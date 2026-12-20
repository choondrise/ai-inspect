import { WordField, Workbook as Grid, type Props } from './Content';
import { sheets } from './example';
export function Workbook(props: Props) {
  const data = props.sheet === 'Details' ? sheets.Details : sheets.Progress;
  const changedCell = (x: number, y: number) =>
    props.processed && props.sheet === 'Progress' && x === 4 && y === 9;
  return (
    <Grid
      {...props}
      data={data.map((r, y) => r.map((v, x) => (changedCell(x, y) ? '70%' : v)))}
      sheetNames={Object.keys(sheets)}
      changedCell={changedCell}
    />
  );
}
export function Paper({ file, select, active, assigned, processed, review }: Props) {
  const notes = file.startsWith('Notes');
  function block(y: number, text: string, changed = false) {
    return <WordField {...{ file, select, active, assigned, review, y, text, changed }} />;
  }
  return (
    <div className="vp-scroll vp-paper" role="region" aria-label="Document page" tabIndex={0}>
      <article>
        <header>NORTH QUAY &nbsp; / &nbsp; SITE 04</header>
        <h2>{block(0, notes ? 'Site notes' : 'Weekly inspection')}</h2>
        <p>{block(1, 'Hall B · 27 November · Week 48')}</p>
        <h3>01 &nbsp; {notes ? 'Observations' : 'Progress summary'}</h3>
        <p>
          {block(
            2,
            notes
              ? 'The roof panels passed the water test. Hold the east entrance until the fire doors are fitted.'
              : 'The inspection team reviewed eight work areas at North Quay. The figures below cover all planned checks for Hall B.',
          )}
        </p>
        <table>
          <tbody>
            {[
              ['Overall progress', processed && !notes ? '70%' : '55%'],
              ['Inspector', 'I. Marin'],
              ['Next visit', '4 December'],
            ].map(([label, v], i) => (
              <tr key={label}>
                <th>{label}</th>
                <td>{block(i + 3, v ?? '', i === 0 && processed && !notes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3>02 &nbsp; Follow-up</h3>
        <p>
          {block(
            6,
            'Confirm the remaining items with the site supervisor before the next inspection.',
          )}
        </p>
        <footer>North Quay &nbsp; / &nbsp; Internal report · 1 of 1</footer>
      </article>
    </div>
  );
}
