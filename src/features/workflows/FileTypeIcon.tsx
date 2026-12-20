import {
  File,
  FileArchive,
  FileBadge,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileType,
} from 'lucide-react';

const icons = {
  excel: FileSpreadsheet,
  word: FileType,
  pdf: FileBadge,
  text: FileText,
  image: FileImage,
  other: File,
};

const extensionKinds = new Map<string, keyof typeof icons>([
  ['xlsx', 'excel'],
  ['xls', 'excel'],
  ['xlsm', 'excel'],
  ['docx', 'word'],
  ['doc', 'word'],
  ['pdf', 'pdf'],
  ['txt', 'text'],
  ['jpg', 'image'],
  ['jpeg', 'image'],
  ['png', 'image'],
]);

export const documentExtensions = [...extensionKinds.keys()]
  .map((extension) => `.${extension}`)
  .join(',');

function kindForFilename(filename: string) {
  const extension = /\.([a-z0-9]+)$/i.exec(filename)?.[1];
  return extension ? extensionKinds.get(extension.toLowerCase()) : undefined;
}

export function isSupportedFilename(filename: string) {
  return kindForFilename(filename) !== undefined;
}

export function FileTypeIcon({ filename, large = false }: { filename: string; large?: boolean }) {
  const kind = kindForFilename(filename) ?? (/\.zip$/i.test(filename) ? 'archive' : 'other');
  const Icon = kind === 'archive' ? FileArchive : icons[kind];
  return (
    <span
      className={large ? 'file-type-icon file-type-icon-large' : 'file-type-icon'}
      data-file-kind={kind}
      aria-hidden="true"
    >
      <Icon />
    </span>
  );
}
