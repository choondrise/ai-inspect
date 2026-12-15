import { AssistantDownloads } from './AssistantDownloads';
import { useLanguage } from '../../shared/language';
import { demoName } from './demoLabels';
import type { ReplyFiles } from './Authoring';
import type { SaveRequest } from './SaveFile';
import { createDemoArchive, createDemoFile, demoOutput } from './simulated-documents';
export function AssistantFiles({
  files,
  saving,
  onSave,
}: {
  files: ReplyFiles;
  saving: boolean;
  onSave: (request: SaveRequest) => void;
}) {
  const { locale } = useLanguage();
  const outputs = files.kinds.map((kind, index) => demoOutput(kind, files.date, index));
  const archive = outputs.length > 3;
  const downloads = archive
    ? [{ name: `Assistant files - ${files.date}.zip`, create: () => createDemoArchive(outputs) }]
    : outputs.map((output) => ({ name: output.name, create: () => createDemoFile(output) }));

  return (
    <AssistantDownloads
      names={downloads.map((download) => demoName(download.name, locale))}
      archivedCount={archive ? outputs.length : undefined}
      saving={saving}
      onSave={(index) => onSave(downloads[index]!)}
    />
  );
}
