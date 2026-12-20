import { z } from 'zod';
import { read, utils } from '@e965/xlsx';

const cellValue = z
  .object({
    t: z.string(),
    f: z.string().optional(),
    w: z.string().optional(),
    v: z.union([z.number(), z.string(), z.boolean()]).nullish(),
  })
  .optional();
function display(input: unknown) {
  const cell = cellValue.parse(input);
  if (!cell) return '';
  if (cell.f) return '=' + cell.f;
  if (cell.t === 'e') return cell.w ?? '#ERROR!';
  if (cell.t === 'b') return cell.v ? 'TRUE' : 'FALSE';
  return String(cell.v ?? '');
}

// Only binary Excel compound documents go through SheetJS. Never convert or
// serialize the parsed data. The original snapshot goes to the broker.
export function legacyWorkbook(bytes: Uint8Array) {
  const signature = [208, 207, 17, 224, 161, 177, 26, 225];
  if (
    bytes.length < 512 ||
    bytes.length > 24 * 1024 * 1024 ||
    signature.some((v, i) => bytes[i] !== v)
  )
    throw new Error('Invalid XLS file.');
  const book = read(bytes, {
    type: 'array',
    bookVBA: false,
    cellHTML: false,
    cellFormula: true,
    cellStyles: false,
    sheetRows: 5001,
  });
  if (!book.SheetNames.length || book.SheetNames.length > 32)
    throw new Error('Unsupported sheet count.');
  let cells = 0,
    characters = 0;
  const sheets = book.SheetNames.map((name) => {
    const sheet = book.Sheets[name];
    if (!sheet || (sheet['!type'] && sheet['!type'] !== 'sheet'))
      throw new Error('Unsupported worksheet.');
    const ref: unknown = sheet['!fullref'] ?? sheet['!ref'] ?? 'A1';
    if (typeof ref !== 'string' || ref.length > 21) throw new Error('Invalid range.');
    const endpoints = ref.split(':');
    if (endpoints.length > 2 || endpoints.some((cell) => !/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(cell)))
      throw new Error('Invalid range.');
    const { r, c } = utils.decode_range(ref).e;
    cells += (r + 1) * (c + 1);
    if (r >= 5000 || c >= 256 || cells > 100000) throw new Error('Worksheet too large.');
    const rows = Array.from({ length: r + 1 }, (_, y) =>
      Array.from({ length: c + 1 }, (_, x) => {
        const cell: unknown = sheet[utils.encode_cell({ r: y, c: x })];
        const value = display(cell);
        characters += value.length;
        if (characters > 2 * 1024 * 1024) throw new Error('Worksheet text too large.');
        return value;
      }),
    );
    return { name, rows };
  });
  return { kind: 'excel' as const, sheets };
}
