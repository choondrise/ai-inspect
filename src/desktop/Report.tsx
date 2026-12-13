import { useQuery, useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CalendarDays,
  Check,
  Files,
  ArrowLeft,
  ArrowRight,
  Download,
  FolderOpen,
} from 'lucide-react';
import { Button, Segmented } from '../shared/ui';
import { FileTypeIcon } from '../features/workflows/FileTypeIcon';
import { runForm, type Card, type Selections, type Reply, type Role } from './contract';
type Mode = 'files' | 'folder';
const labels = { workbook: 'Excel workbook', previous: 'Word template' };
const stages = {
  checking: 'Checking files',
  uploading: 'Uploading',
  running: 'Generating report',
  downloading: 'Downloading',
  stopping: 'Stopping',
  idle: 'Please wait',
};
function today() {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
export function Report({
  card,
  savedFolder,
  mode,
  onMode,
  back,
}: {
  card: Card;
  savedFolder: string;
  mode: Mode;
  onMode: (mode: Mode) => void;
  back: () => void;
}) {
  const { project } = card;
  const [files, setFiles] = useState<Selections>({});
  const [folder, setFolder] = useState(savedFolder);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(runForm),
    defaultValues: { workbook: '', previous: '', date: today() },
  });
  const reportDate = useWatch({ control, name: 'date' });
  function replace(selected: Selections) {
    setFiles(selected);
    for (const role of ['workbook', 'previous'] as const)
      setValue(role, selected[role]?.id ?? '', { shouldValidate: !!errors[role] });
  }
  const action = useMutation({
    mutationFn: (op: () => Promise<Reply>) => op(),
    onMutate: () => setError(''),
    onError: () => setError('Operation failed.'),
    onSuccess: (r) => {
      if (r.error) setError(r.error);
      if (r.output) setResult(r.output);
      if (r.saved) setSaved(true);
      if (r.folder) setFolder(r.folder);
      if (r.files) replace(r.folder || r.error ? r.files : { ...files, ...r.files });
    },
  });
  const busy = action.isPending;
  const progress = useQuery({
    queryKey: ['operation'],
    queryFn: () => window.inspect.status({}),
    enabled: busy,
    refetchInterval: busy ? 300 : false,
    gcTime: 0,
  });
  const status = busy ? progress.data?.status : undefined;
  function change(next: Mode) {
    if (next === mode) return;
    replace({});
    setError('');
    onMode(next);
  }
  function choose(role: Role) {
    action.mutate(() => window.inspect.file({ role }));
  }
  const submit = handleSubmit((data) =>
    action.mutate(() => window.inspect.run({ project, ...data })),
  );
  return (
    <form
      className="desktop-report"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && !result) void submit(e);
      }}
    >
      <div className="app-main">
        <Button
          tone="quiet"
          disabled={busy}
          onClick={
            result
              ? () => {
                  setResult('');
                  setSaved(false);
                  setError('');
                }
              : back
          }
        >
          <ArrowLeft size={16} /> {result ? 'Run setup' : 'Back to workflows'}
        </Button>
        <div className="app-heading">
          <div>
            <h2>{result ? 'Report result' : card.name}</h2>
            <p>
              {result
                ? 'Open the saved document in Word and review it before use.'
                : 'Confirm the source files and date before you run.'}
            </p>
          </div>
        </div>
        {result ? (
          <>
            <div className="result-tools">
              <span className="tag">
                <Check size={14} /> Files ready
              </span>
              <strong>{card.name}</strong>
            </div>
            <article className="file-result">
              <FileTypeIcon filename={result} large />
              <div>
                <h3>{result}</h3>
                <p>Word file</p>
              </div>
              <Button disabled={busy} onClick={() => action.mutate(() => window.inspect.save({}))}>
                <Download size={16} />
                Save
              </Button>
            </article>
          </>
        ) : (
          <fieldset disabled={busy}>
            <section>
              <div className="section-title">
                <Files size={18} />
                <h3>Input files</h3>
              </div>
              <Segmented
                label="Input method"
                options={[
                  { value: 'files', label: 'Choose files' },
                  { value: 'folder', label: 'Use saved folder' },
                ]}
                value={mode}
                onChange={change}
              />
              {mode === 'folder' && (
                <div className="desktop-buttons">
                  <Button
                    onClick={() =>
                      action.mutate(() =>
                        window.inspect
                          .folder({ project, choose: false })
                          .then((r) =>
                            r.folder || r.error
                              ? r
                              : window.inspect.folder({ project, choose: true }),
                          ),
                      )
                    }
                  >
                    <FolderOpen size={16} />
                    Find latest files
                  </Button>
                  <Button
                    onClick={() =>
                      action.mutate(() => window.inspect.folder({ project, choose: true }))
                    }
                  >
                    Choose folder
                  </Button>
                  <span>{folder}</span>
                  <p className="hint">
                    Find latest files suggests the most recently modified workbook and Word
                    template. You can replace either file.
                  </p>
                </div>
              )}
              {(['workbook', 'previous'] as const).map((role) => {
                const file = files[role];
                return (
                  <div key={role} className="desktop-field">
                    <strong>{labels[role]}</strong>
                    <Button
                      aria-label={labels[role]}
                      aria-description={file?.name}
                      aria-invalid={!!errors[role]}
                      onClick={() => choose(role)}
                    >
                      <FileTypeIcon
                        filename={
                          file?.name ?? (role === 'workbook' ? 'report.xlsx' : 'report.docx')
                        }
                      />
                      {file
                        ? file.name + ' · ' + new Date(file.modified).toLocaleString()
                        : 'Select a file'}
                    </Button>

                    {errors[role] && <span role="alert">Choose the {labels[role]}.</span>}
                  </div>
                );
              })}
            </section>
            <section>
              <div className="section-title">
                <CalendarDays size={18} />
                <h3>Run details</h3>
              </div>
              <label className="desktop-field">
                <strong>Report date</strong>
                <input
                  type="date"
                  aria-description={reportDate}
                  aria-invalid={!!errors.date}
                  {...register('date')}
                />
              </label>
              {errors.date && <span role="alert">Choose a valid date.</span>}
            </section>
          </fieldset>
        )}
      </div>
      <div className="report-actions">
        {error && <p role="alert">{error}</p>}
        {saved && !error && <span role="status">Document saved.</span>}
        {status && status.stage !== 'idle' ? (
          <>
            <span role="status">
              {stages[status.stage]}… {status.percent !== undefined ? status.percent + '%' : ''}
            </span>
            <Button
              disabled={status.stage === 'stopping'}
              onClick={() => void window.inspect.stop({})}
            >
              Stop
            </Button>
          </>
        ) : !result ? (
          <Button type="submit" disabled={busy} tone="primary">
            Run workflow <ArrowRight size={16} />
          </Button>
        ) : (
          <Button disabled={busy} onClick={back}>
            Back to workflows
          </Button>
        )}
      </div>
    </form>
  );
}
