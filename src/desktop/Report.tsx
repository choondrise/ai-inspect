import { calendarDate } from '../shared/localization';
import { useLanguage } from '../shared/language';
import { StopReply } from '../shared/StopReply';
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
const labels = { workbook: 'Excel workbook', previous: 'Word template' } as const;
const stages = {
  checking: 'Checking files',
  uploading: 'Uploading',
  running: 'Generating report',
  downloading: 'Downloading',
  stopping: 'Stopping',
  idle: 'Please wait',
} as const;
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
  onFolder,
  observe,
  mode,
  onMode,
  back,
}: {
  card: Card;
  savedFolder: string;
  observe: (reply: Reply) => void;
  onFolder: (name: string) => void;
  mode: Mode;
  onMode: (mode: Mode) => void;
  back: () => void;
}) {
  const { t, locale, message } = useLanguage();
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
      observe(r);
      if (r.error) setError(r.error);
      if (r.output) setResult(r.output);
      if (r.saved) setSaved(true);
      if (r.folder) {
        setFolder(r.folder);
        onFolder(r.folder);
      }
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
          <ArrowLeft size={16} /> {result ? t('Run setup') : t('Back to workflows')}
        </Button>
        <div className="app-heading">
          <div>
            <h2>{result ? t('Report result') : card.name}</h2>
            <p>
              {result
                ? t('Open the saved document in Word and review it before use.')
                : t('Confirm the source files and date before you run.')}
            </p>
          </div>
        </div>
        {result ? (
          <>
            <div className="result-tools">
              <span className="tag">
                <Check size={14} /> {t('Files ready')}
              </span>
              <strong>{card.name}</strong>
            </div>
            <article className="file-result">
              <FileTypeIcon filename={result} large />
              <div>
                <h3>{result}</h3>
                <p>{t('Word file')}</p>
              </div>
              <Button disabled={busy} onClick={() => action.mutate(() => window.inspect.save({}))}>
                <Download size={16} />
                {t('Save')}
              </Button>
            </article>
          </>
        ) : (
          <fieldset disabled={busy}>
            <section>
              <div className="section-title">
                <Files size={18} />
                <h3>{t('Input files')}</h3>
              </div>
              <Segmented
                label={t('Input method')}
                options={[
                  { value: 'files', label: t('Choose files') },
                  { value: 'folder', label: t('Use saved folder') },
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
                    {t('Find latest files')}
                  </Button>
                  <Button
                    onClick={() =>
                      action.mutate(() => window.inspect.folder({ project, choose: true }))
                    }
                  >
                    {t('Choose folder')}
                  </Button>
                  <span>{folder}</span>
                  <p className="hint">
                    {t(
                      'We suggest the most recently modified workbook and Word template. You can replace either file.',
                    )}
                  </p>
                </div>
              )}
              {(['workbook', 'previous'] as const).map((role) => {
                const file = files[role];
                return (
                  <div key={role} className="desktop-field">
                    <strong>{t(labels[role])}</strong>
                    <Button
                      aria-label={t(labels[role])}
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
                        ? file.name + ' · ' + new Date(file.modified).toLocaleString(locale)
                        : t('Select a file')}
                    </Button>

                    {errors[role] && (
                      <span role="alert">
                        {t(
                          role === 'workbook'
                            ? 'Choose the Excel workbook.'
                            : 'Choose the Word template.',
                        )}
                      </span>
                    )}
                  </div>
                );
              })}
            </section>
            <section>
              <div className="section-title">
                <CalendarDays size={18} />
                <h3>{t('Run details')}</h3>
              </div>
              <label className="desktop-field">
                <strong>{t('Report date')}</strong>
                <input
                  type="date"
                  aria-description={reportDate}
                  aria-invalid={!!errors.date}
                  {...register('date')}
                />
                {locale === 'hr' && reportDate && (
                  <span className="hint">{calendarDate(reportDate, locale)}</span>
                )}
              </label>
              {errors.date && <span role="alert">{t('Choose a valid date.')}</span>}
            </section>
          </fieldset>
        )}
      </div>
      <div className="report-actions">
        {error && <p role="alert">{message(error)}</p>}
        {saved && !error && <span role="status">{t('Document saved.')}</span>}
        {status && status.stage !== 'idle' ? (
          <>
            <span role="status">
              {t(stages[status.stage])}… {status.percent !== undefined ? status.percent + '%' : ''}
            </span>
            <StopReply onStop={() => void window.inspect.stop({})} />
          </>
        ) : !result ? (
          <Button type="submit" disabled={busy} tone="primary">
            {t('Run workflow')} <ArrowRight size={16} />
          </Button>
        ) : (
          <Button disabled={busy} onClick={back}>
            {t('Back to workflows')}
          </Button>
        )}
      </div>
    </form>
  );
}
