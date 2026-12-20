import { legacyWorkbook } from './legacyWorkbook';
import { unzipSync } from 'fflate';

type Block = { text: string; location: string; style?: string };
export type VisualPreview =
  | { kind: 'word'; blocks: Block[] }
  | { kind: 'excel'; sheets: { name: string; rows: string[][] }[] };

const wordNS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const excelNS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const packageNS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const mib = 1024 * 1024;
class LimitError extends Error {}
function limit(exceeded: boolean) {
  if (exceeded) throw new LimitError('This document exceeds the read-only preview limits.');
}
function invalid(): never {
  throw new Error('Unsupported document structure.');
}
function descendants(el: Element, tag: string) {
  return Array.from(el.getElementsByTagNameNS(el.namespaceURI, tag));
}

// Inflate only displayable XML. In particular, never extract media, macros,
// linked resources or embedded objects. Bound stored bytes as well as deflate output.
function archive(bytes: Uint8Array, word: boolean) {
  limit(bytes.length > 32 * mib);
  let entries = 0,
    expanded = 0;
  const sizes = new Map<string, number>();
  const parts = unzipSync(bytes, {
    filter(part) {
      limit(++entries > 4096 || part.name.length > 1024);
      if (
        word
          ? part.name !== 'word/document.xml'
          : !['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml'].includes(
              part.name,
            ) && !/^xl\/worksheets\/[\w.-]+\.xml$/.test(part.name)
      )
        return false;
      if (sizes.has(part.name) || !part.originalSize || !part.size) return invalid();
      expanded += Math.max(part.size, part.originalSize);
      limit(expanded > 8 * mib);
      sizes.set(part.name, part.originalSize);
      return true;
    },
  });
  return (path: string, root: string, ns: string) => {
    const data = parts[path];
    if (!data || data.length !== sizes.get(path)) return invalid();
    // A package part may be read only once, including large shared string tables.
    sizes.delete(path);
    const xml = new TextDecoder('utf-8', { fatal: true }).decode(data);
    if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(xml)) return invalid();
    limit((xml.match(/</g)?.length ?? 0) > 350000);
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const element = doc.documentElement;
    if (
      element.namespaceURI !== ns ||
      element.localName !== root ||
      doc.getElementsByTagName('parsererror').length
    )
      return invalid();
    return element;
  };
}
type ReadPart = ReturnType<typeof archive>;
function wordPreview(read: ReadPart): VisualPreview {
  const root = read('word/document.xml', 'document', wordNS);
  const body = descendants(root, 'body')[0] ?? invalid();
  const blocks: Block[] = [];
  const tables = new Map(descendants(body, 'tbl').map((table, index) => [table, index + 1]));
  const paragraphs = descendants(body, 'p');
  limit(paragraphs.length > 5000);
  // The absolute paragraph number counts blank paragraphs and table cells too.
  for (const [index, p] of paragraphs.entries()) {
    const nodes = descendants(p, '*');
    if (nodes.some((el) => el.localName === 'p')) return invalid();
    const text = nodes
      .map((el) => {
        switch (el.localName) {
          case 't':
            return el.textContent;
          case 'tab':
            return el.parentElement?.localName === 'r' ? '\t' : '';
          case 'br':
          case 'cr':
            return '\n';
          default:
            return '';
        }
      })
      .join('');
    if (!text.trim()) continue;
    let location = 'Body paragraph ' + (index + 1);
    let row: Element | null = null,
      cell: Element | null = null;
    for (let parent = p.parentElement; parent; parent = parent.parentElement) {
      if (parent.localName === 'tc') cell = parent;
      if (parent.localName === 'tr') row = parent;
      if (parent.localName === 'tbl' && row && cell) {
        location +=
          ' · table ' +
          (tables.get(parent) ?? invalid()) +
          ', row ' +
          ordinal(row) +
          ', cell ' +
          ordinal(cell);
        break;
      }
    }
    const style = nodes.find((el) => el.localName === 'pStyle')?.getAttributeNS(wordNS, 'val');
    blocks.push({ text, location, ...(style ? { style } : {}) });
  }
  if (!blocks.length) return invalid();
  return { kind: 'word', blocks };
}
function ordinal(node: Element) {
  let n = 1;
  for (let prev = node.previousSibling; prev; prev = prev.previousSibling) {
    if (prev.nodeName === node.nodeName) n++;
  }
  return n;
}
function richText(node: Element) {
  return descendants(node, 't')
    .filter((el) => el.parentElement?.localName !== 'rPh')
    .map((el) => el.textContent)
    .join('');
}
function value(cell: Element, strings: string[]) {
  const type = cell.getAttribute('t');
  if (type === 'inlineStr') return richText(cell);
  const formula = descendants(cell, 'f')[0]?.textContent;
  if (formula) return '=' + formula;
  const raw = descendants(cell, 'v')[0]?.textContent ?? '';
  if (type === 's') return /^\d+$/.test(raw) ? (strings[Number(raw)] ?? invalid()) : invalid();
  if (type === 'b' && raw) {
    if (!['0', '1', 'true', 'false'].includes(raw)) return invalid();
    return raw === '1' || raw === 'true' ? 'TRUE' : 'FALSE';
  }
  return raw;
}
function worksheet(
  root: Element,
  strings: string[],
  budget: { cells: number; characters: number },
) {
  const rows: string[][] = [];
  let height = 0,
    width = 0;
  const data = descendants(root, 'sheetData')[0] ?? invalid();
  for (const row of descendants(data, 'row')) {
    if (row.parentElement !== data) return invalid();
    const y = Number(row.getAttribute('r') ?? height + 1);
    if (!Number.isInteger(y) || y <= height) return invalid();
    limit(y > 5000);
    const cells: string[] = [];
    for (const cell of descendants(row, 'c')) {
      if (cell.parentElement !== row) return invalid();
      const address = cell.getAttribute('r');
      let x = cells.length + 1;
      if (address) {
        const match = /^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(address);
        if (!match || Number(match[2]) !== y) return invalid();
        x = 0;
        for (const letter of match[1] ?? '') x = x * 26 + letter.charCodeAt(0) - 64;
      }
      if (x <= cells.length) return invalid();
      limit(x > 256);
      const content = value(cell, strings);
      budget.characters += content.length;
      limit(budget.characters > 2 * mib);
      while (cells.length < x - 1) cells.push('');
      cells.push(content);
    }
    width = Math.max(width, cells.length, 1);
    height = y;
    limit(budget.cells + height * width > 100000);
    while (rows.length < height - 1) rows.push([]);
    rows.push(cells);
  }
  budget.cells += height * width;
  for (const row of rows) while (row.length < width) row.push('');
  return rows.length ? rows : [['']];
}
function excelPreview(read: ReadPart): VisualPreview {
  const book = read('xl/workbook.xml', 'workbook', excelNS);
  const relationships = read('xl/_rels/workbook.xml.rels', 'Relationships', packageNS);
  const targets = new Map<string, string>();
  let strings: string[] = [];
  for (const rel of descendants(relationships, 'Relationship')) {
    const type = rel.getAttribute('Type');
    if (type !== relNS + '/worksheet' && type !== relNS + '/sharedStrings') continue;
    if (rel.getAttribute('TargetMode') === 'External') return invalid();
    const target = rel.getAttribute('Target') ?? invalid();
    const path = target.startsWith('/') ? target.slice(1) : 'xl/' + target;
    if (type === relNS + '/sharedStrings') {
      if (path !== 'xl/sharedStrings.xml') return invalid();
      strings = descendants(read(path, 'sst', excelNS), 'si').map(richText);
    } else {
      const id = rel.getAttribute('Id') ?? invalid();
      if (targets.has(id) || !path.startsWith('xl/worksheets/')) return invalid();
      targets.set(id, path);
    }
  }
  const sheets = descendants(book, 'sheet');
  limit(sheets.length > 32);
  if (!sheets.length) return invalid();
  const names = new Set<string>(),
    paths = new Set<string>();
  const budget = { cells: 0, characters: 0 };
  return {
    kind: 'excel',
    sheets: sheets.map((sheet) => {
      const name = sheet.getAttribute('name');
      const path = targets.get(sheet.getAttributeNS(relNS, 'id') ?? '');
      if (!name || name.length > 31 || !path || names.has(name.toLowerCase()) || paths.has(path))
        return invalid();
      names.add(name.toLowerCase());
      paths.add(path);
      return { name, rows: worksheet(read(path, 'worksheet', excelNS), strings, budget) };
    }),
  };
}
export function parsePreview(name: string, bytes: Uint8Array): VisualPreview {
  try {
    if (/\.docx$/i.test(name)) return wordPreview(archive(bytes, true));
    if (/\.xls$/i.test(name)) return legacyWorkbook(bytes);
    if (/\.xls[xm]$/i.test(name)) return excelPreview(archive(bytes, false));
    return invalid();
  } catch (error) {
    if (error instanceof LimitError) throw error;
    throw new Error(
      'Cannot preview this document. Choose a valid, unencrypted DOCX, XLS, XLSM or XLSX file.',
    );
  }
}
