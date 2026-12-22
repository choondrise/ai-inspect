export type FileName = string;
export const workbook = (name: string) => /\.xls[xm]?$/i.test(name);
export function uniqueNames(existing: string[], incoming: string[]) {
  const used = new Set(existing.map((name) => name.toLowerCase()));
  return incoming.map((name) => {
    const dot = name.lastIndexOf('.');
    let candidate = name;
    let n = 2;
    while (used.has(candidate.toLowerCase()))
      candidate = name.slice(0, dot) + ' (' + n++ + ')' + name.slice(dot);
    used.add(candidate.toLowerCase());
    return candidate;
  });
}
export type Sheet = string;
export type Picked = {
  file: FileName;
  label: string;
  sheet?: Sheet;
  occurrence?: number;
  startOffset?: string;
  endOffset?: string;
  x: number;
  y: number;
  endX: number;
  endY: number;
};
export type Rule = { target: Picked; sources: Picked[]; text: string };
export function range(sheet: Sheet, x: number, y: number, endX = x, endY = y, file = ''): Picked {
  const address = (a: number, b: number) => columnLabel(a) + (b + 1);
  const left = Math.min(x, endX),
    top = Math.min(y, endY),
    right = Math.max(x, endX),
    bottom = Math.max(y, endY);
  return {
    file,
    sheet,
    x: left,
    y: top,
    endX: right,
    endY: bottom,
    label:
      sheet +
      ' · ' +
      address(left, top) +
      (left === right && top === bottom ? '' : ':' + address(right, bottom)),
  };
}
export function field(file: FileName, label: string, y: number, x = 0): Picked {
  return { file, label, y, endY: y, x, endX: x + label.length };
}
export function contains(
  p: Picked,
  file: FileName,
  sheet: Sheet | undefined,
  x: number,
  y: number,
) {
  return p.file === file && p.sheet === sheet && y >= p.y && y <= p.endY && x >= p.x && x <= p.endX;
}
export function columnLabel(index: number) {
  let result = '';
  for (let i = index + 1; i > 0; i = Math.floor((i - 1) / 26))
    result = String.fromCharCode(65 + ((i - 1) % 26)) + result;
  return result;
}

export const reference = (p: Picked) => '[' + p.file + ' · ' + p.label + ']';
