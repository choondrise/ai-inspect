import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from '@xmldom/xmldom';
import { strToU8, zipSync } from 'fflate';
import { parsePreview } from '../src/desktop/visualPreview.ts';

const wordNS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const excelNS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const packageNS = 'http://schemas.openxmlformats.org/package/2006/relationships';
function preview(name, parts) {
  const original = globalThis.DOMParser;
  globalThis.DOMParser = class extends DOMParser {
    constructor() {
      super({
        onError() {
          throw new Error('Malformed test data');
        },
      });
    }
  };
  try {
    const bytes = zipSync(
      Object.fromEntries(Object.entries(parts).map(([path, data]) => [path, strToU8(data)])),
    );
    return parsePreview(name, bytes);
  } finally {
    if (original) globalThis.DOMParser = original;
    else delete globalThis.DOMParser;
  }
}
function word(body, preamble = '') {
  return preview('Inspection.DOCX', {
    'word/document.xml':
      preamble + '<w:document xmlns:w="' + wordNS + '"><w:body>' + body + '</w:body></w:document>',
  });
}
function workbook(data, target = '/xl/worksheets/site.xml', sheet = 'Site') {
  return preview('Areas.xlsx', {
    'xl/workbook.xml': `<workbook xmlns="${excelNS}" xmlns:r="${relNS}"><sheets><sheet name="${sheet}" r:id="r2"/><sheet name="Totals" r:id="r1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${packageNS}"><Relationship Id="r1" Type="${relNS}/worksheet" Target="worksheets/summary.xml"/><Relationship Id="r2" Type="${relNS}/worksheet" Target="${target}"/><Relationship Id="r3" Type="${relNS}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`,
    'xl/sharedStrings.xml': `<sst xmlns="${excelNS}"><si><r><t>North</t></r><r><t> Quay</t></r></si></sst>`,
    'xl/worksheets/site.xml': `<worksheet xmlns="${excelNS}"><sheetData>${data}</sheetData></worksheet>`,
    'xl/worksheets/summary.xml': `<worksheet xmlns="${excelNS}"><sheetData><row><c><f>SUM(Site!C2:C5)</f><v>45</v></c></row></sheetData></worksheet>`,
  });
}

test('Word preview preserves run text and locates repeated text across blank lines and table cells', () => {
  const name = '<w:r><w:t>Čakovec &amp; </w:t></w:r><w:r><w:t>Split</w:t></w:r>';
  const doc = word(
    `<w:p><w:pPr><w:pStyle w:val="Heading1"/><w:tabs><w:tab w:val="left"/></w:tabs></w:pPr>${name}</w:p><w:p/><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Area</w:t><w:tab/><w:t>1</w:t><w:br/><w:t>2</w:t></w:r></w:p></w:tc><w:tc><w:p>${name}</w:p></w:tc></w:tr></w:tbl>`,
  );
  assert.deepEqual(doc, {
    kind: 'word',
    blocks: [
      { style: 'Heading1', location: 'Body paragraph 1', text: 'Čakovec & Split' },
      { location: 'Body paragraph 3 · table 1, row 1, cell 1', text: 'Area\t1\n2' },
      { location: 'Body paragraph 4 · table 1, row 1, cell 2', text: 'Čakovec & Split' },
    ],
  });
});
test('Excel preview follows workbook ordering and relationships, preserves holes and displays formulas inertly', () => {
  const book = workbook(
    '<row r="2"><c r="B2" t="s"><v>0</v></c><c r="C2"><v>45</v></c></row><row r="4"><c t="inlineStr"><is><t>Hall</t></is></c><c t="b"><v>1</v></c></row>',
  );
  assert.deepEqual(book, {
    kind: 'excel',
    sheets: [
      {
        name: 'Site',
        rows: [
          ['', '', ''],
          ['', 'North Quay', '45'],
          ['', '', ''],
          ['Hall', 'TRUE', ''],
        ],
      },
      { name: 'Totals', rows: [['=SUM(Site!C2:C5)']] },
    ],
  });
});
test('Excel preview rejects ambiguous references, duplicate sheets, missing strings and non-local resources', () => {
  for (const data of [
    '<row><c r="A2"/></row>',
    '<row><c r="A1"/><c r="A1"/></row>',
    '<row><c t="s"><v>4</v></c></row>',
  ])
    assert.throws(() => workbook(data), /Cannot preview/);
  for (const target of [
    'https://example.invalid/path',
    '../worksheets/site.xml',
    'worksheets/summary.xml',
  ])
    assert.throws(() => workbook('', target), /Cannot preview/);
  assert.throws(() => workbook('', undefined, 'TOTALS'), /Cannot preview/);
});
test('Rejects malformed packages and document declarations without exposing content', () => {
  assert.throws(() => parsePreview('work.xlsx', new Uint8Array([0, 2])), /Cannot preview/);
  assert.throws(() => word('<w:p>'), /Cannot preview/);
  assert.throws(
    () => word('<w:p><w:r><w:t>name</w:t></w:r></w:p>', '<!DOCTYPE x [<!ENTITY x "test">]>'),
    /Cannot preview/,
  );
  assert.throws(() => word('<w:p/>'), /Cannot preview/);
});
test('Preview limits bound sparse grid dimensions, paragraph counts and decompression', () => {
  for (const data of [
    '<row r="5001"/>',
    '<row><c r="XFD1"/></row>',
    '<row r="5000"><c r="Z5000"/></row>',
  ])
    assert.throws(() => workbook(data), /limits/);
  assert.throws(() => word('<w:p/>'.repeat(5001)), /limits/);
  assert.throws(() => word('x'.repeat(8 * 1024 * 1024)), /limits/);
});
