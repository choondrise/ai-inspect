import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { Button } from '../../shared/ui';

export type SaveRequest = { name: string; create: () => Blob };
type Download = { name: string; blob: Blob };
type SavePicker = (options: { suggestedName: string }) => Promise<FileSystemFileHandle>;

export function useSaveFile() {
  const [download, setDownload] = useState<Download | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function clearSaveStatus() {
    setStatus('');
    setError('');
  }

  async function save(request: SaveRequest) {
    clearSaveStatus();
    const showPicker = (window as Window & { showSaveFilePicker?: SavePicker }).showSaveFilePicker;

    setSaving(true);
    try {
      if (!showPicker) {
        setDownload({ name: request.name, blob: request.create() });
        return;
      }

      let destination: FileSystemFileHandle;
      try {
        destination = await showPicker.call(window, { suggestedName: request.name });
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === 'AbortError') return;
        if (cause instanceof DOMException && cause.name === 'SecurityError') {
          setDownload({ name: request.name, blob: request.create() });
          return;
        }
        throw cause;
      }

      const file = await destination.createWritable();
      try {
        await file.write(request.create());
        await file.close();
      } catch (cause) {
        await file.abort().catch(() => undefined);
        throw cause;
      }
      setStatus(`Saved ${destination.name}.`);
    } catch {
      setError(`Could not save ${request.name}. Choose a writable location and try again.`);
    } finally {
      setSaving(false);
    }
  }

  return {
    download,
    closeDownload: () => setDownload(null),
    status,
    error,
    saving,
    save,
    clearSaveStatus,
  };
}

export function SaveFileFallback({
  download,
  onClose,
}: {
  download: Download;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const description = useId();
  const [url, setUrl] = useState('');

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(download.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [download]);

  return createPortal(
    <dialog
      className="save-dialog"
      ref={dialog}
      aria-labelledby={title}
      aria-describedby={description}
      onClose={onClose}
    >
      <h2 id={title}>Choose where to save</h2>
      <p className="save-filename">{download.name}</p>
      <p id={description}>
        Right-click the download link and choose <strong>Save Link As</strong> to pick a folder.
        Clicking the link uses your browser’s download settings.
      </p>
      <div className="form-actions">
        <Button onClick={() => dialog.current?.close()}>Close</Button>
        {url && (
          <a className="button button-primary" href={url} download={download.name}>
            Download file
          </a>
        )}
      </div>
    </dialog>,
    document.body,
  );
}
