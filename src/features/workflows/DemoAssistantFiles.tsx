import { ArrowDownToLine } from 'lucide-react';
import { Button } from '../../shared/ui';
import { FileTypeIcon } from './FileTypeIcon';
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
  const outputs = files.kinds.map((kind, index) => demoOutput(kind, files.date, index));
  const archive = outputs.length > 3;
  const downloads = archive
    ? [{ name: `Assistant files - ${files.date}.zip`, create: () => createDemoArchive(outputs) }]
    : outputs.map((output) => ({ name: output.name, create: () => createDemoFile(output) }));

  return (
    <ul className="assistant-files" aria-label="Files from the assistant">
      {downloads.map((download) => (
        <li className="assistant-file" key={download.name}>
          <FileTypeIcon filename={download.name} />
          <div className="assistant-file-details">
            <span>{download.name}</span>
            {archive && <small>{outputs.length} files</small>}
          </div>
          <Button
            className="assistant-file-download"
            aria-label={`Download ${download.name}`}
            title={`Download ${download.name}`}
            disabled={saving}
            onClick={() => onSave(download)}
          >
            <ArrowDownToLine size={16} aria-hidden="true" />
          </Button>
        </li>
      ))}
    </ul>
  );
}
