import { useEffect, useId, useState } from 'react';

import { Button } from '../../shared/ui';

import { AppDialog } from './AppDialog';

export type SaveRequest = { workflow?: string; name: string; create: () => Blob };
type Download = { name: string; blob: Blob } | { name: string; request: SaveRequest };
type SavePicker = (options: {
  suggestedName: string;
  id?: string;
}) => Promise<FileSystemFileHandle>;

export function useSaveFile() {
  const [download, setDownload] = useState<Download | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function clearSaveStatus() {
    setStatus('');
    setError('');
  }

  function save(request: SaveRequest) {
    clearSaveStatus();
    if ('showSaveFilePicker' in window && typeof window.showSaveFilePicker === 'function') {
      setDownload({ name: request.name, request });
    } else {
      void chooseLocation(request);
    }
  }

  async function chooseLocation(request: SaveRequest) {
    setDownload(null);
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
        destination = await showPicker.call(window, {
          suggestedName: request.name,
          ...(request.workflow
            ? { id: request.workflow.replace(/[^A-Za-z0-9_-]/g, '_').slice(-32) }
            : {}),
        });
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
    chooseLocation,
    closeDownload: () => setDownload(null),
    status,
    error,
    saving,
    save,
    clearSaveStatus,
  };
}

export function SaveDialog({
  download,
  onClose,
  chooseLocation,
}: {
  download: Download;
  onClose: () => void;
  chooseLocation: (request: SaveRequest) => Promise<void>;
}) {
  const title = useId();
  const description = useId();
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!('blob' in download)) return;
    const objectUrl = URL.createObjectURL(download.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [download]);
  return (
    <AppDialog label={title} description={description} onClose={onClose}>
      <h2 id={title}>Choose where to save</h2>
      <p className="save-filename">{download.name}</p>
      <p id={description}>
        {'request' in download ? (
          'Choose a folder and file name on your device.'
        ) : (
          <>
            Right-click the download link and choose <strong>Save Link As</strong> to pick a folder.
            Clicking the link uses your browser’s download settings.
          </>
        )}
      </p>
      <div className="form-actions">
        <Button onClick={onClose}>Close</Button>
        {'request' in download ? (
          <Button tone="primary" onClick={() => void chooseLocation(download.request)}>
            Choose location
          </Button>
        ) : (
          url && (
            <a className="button button-primary" href={url} download={download.name}>
              Download file
            </a>
          )
        )}
      </div>
    </AppDialog>
  );
}
