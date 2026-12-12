import { outputFormats, type OutputKind } from './model';

const encoder = new TextEncoder();

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// Demo downloads use stored ZIP entries, including the parts inside a Word document.
function zip(parts: readonly (readonly [string, string | Uint8Array<ArrayBuffer>])[]) {
  const local: Uint8Array<ArrayBuffer>[] = [];
  const directory: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  let directorySize = 0;

  for (const [path, content] of parts) {
    const name = encoder.encode(path);
    const bytes = typeof content === 'string' ? encoder.encode(content) : content;
    const checksum = crc32(bytes);
    const header = new ArrayBuffer(30 + name.length);
    const file = new DataView(header);
    file.setUint32(0, 0x04034b50, true);
    file.setUint16(4, 20, true);
    file.setUint16(6, 0x0800, true);
    file.setUint32(14, checksum, true);
    file.setUint32(18, bytes.length, true);
    file.setUint32(22, bytes.length, true);
    file.setUint16(26, name.length, true);
    new Uint8Array(header, 30).set(name);
    local.push(new Uint8Array(header), bytes);

    const index = new ArrayBuffer(46 + name.length);
    const entry = new DataView(index);
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(8, 0x0800, true);
    entry.setUint32(16, checksum, true);
    entry.setUint32(20, bytes.length, true);
    entry.setUint32(24, bytes.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(42, offset, true);
    new Uint8Array(index, 46).set(name);
    directory.push(new Uint8Array(index));
    offset += header.byteLength + bytes.length;
    directorySize += index.byteLength;
  }

  const footer = new ArrayBuffer(22);
  const end = new DataView(footer);
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, directory.length, true);
  end.setUint16(10, directory.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  const archive = new Uint8Array(offset + directorySize + footer.byteLength);
  let position = 0;
  for (const bytes of [...local, ...directory, new Uint8Array(footer)]) {
    archive.set(bytes, position);
    position += bytes.byteLength;
  }
  return archive;
}

function sampleReport(date: string, trial: boolean) {
  return zip(
    Object.entries({
      '[Content_Types].xml':
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      '_rels/.rels':
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
      'word/document.xml': `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>AI Inspect demo document${trial ? ' · Trial output' : ''}</w:t></w:r></w:p><w:p><w:r><w:t>Weekly inspection report · ${date}</w:t></w:r></w:p><w:sectPr/></w:body></w:document>`,
    }),
  );
}

export function demoOutput(kind: OutputKind, date: string, index: number, trial = false) {
  const extractNumber = String(index + 1).padStart(2, '0');
  const formats = {
    'inspection-report': {
      name: `Inspection report - ${date}.docx`,
      create: () => sampleReport(date, trial),
    },
    'site-register': {
      name: 'Site notes register.txt',
      create: () => encoder.encode('AI Inspect demo site notes register'),
    },
    'follow-up-summary': {
      name: `Follow-up summary - ${date}.txt`,
      create: () => encoder.encode(`AI Inspect demo follow-up summary\nReport date: ${date}`),
    },
    'batch-extract': {
      name: `Inspection extract ${extractNumber}.txt`,
      create: () =>
        encoder.encode(`AI Inspect demo extract ${extractNumber}\nReport date: ${date}`),
    },
    'handover-note': {
      name: 'Daily handover note.txt',
      create: () =>
        encoder.encode(`AI Inspect demo handover\nReport date: ${date}\nReview open site items.`),
    },
  };
  const mimeType =
    kind === 'inspection-report'
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : 'text/plain';
  const file = formats[kind];
  const create =
    trial && kind !== 'inspection-report'
      ? () => new Uint8Array([...encoder.encode('Trial output\n'), ...file.create()])
      : file.create;
  return { ...file, create, format: outputFormats[kind], mimeType };
}

type DemoOutput = ReturnType<typeof demoOutput>;

export function createDemoFile(output: DemoOutput) {
  return new Blob([output.create()], { type: output.mimeType });
}

export function createDemoArchive(outputs: readonly DemoOutput[]) {
  const bytes = zip(outputs.map((output) => [output.name, output.create()] as const));
  return new Blob([bytes], { type: 'application/zip' });
}
