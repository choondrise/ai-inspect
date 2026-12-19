import { calendarDate } from '../shared/localization';
import { useLanguage } from '../shared/language';
import { StopReply } from '../shared/StopReply';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { SetupStep, InputMode } from '../features/workflows/RunFields';
import { GuidedRun, RunFile, FolderActions } from './GuidedRun';
import { RunResults } from '../features/workflows/RunResults';
import { runForm, type Card, type Selections, type Reply } from './contract';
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
  folders,
  observe,
  mode,
  onMode,
  back,
}: {
  card: Card;
  folders: string[];
  observe: (reply: Reply) => void;

  mode: InputMode;
  onMode: (mode: InputMode) => void;
  back: () => void;
}) {
  const { t, locale, message } = useLanguage();
  const { project } = card;
  const [step, setStep] = useState<SetupStep>(1);
  const [files, setFiles] = useState<Selections>({});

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
    resolver: zodResolver(step === 1 ? runForm.extend({ date: z.string() }) : runForm),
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
      if (r.notice) setError(r.notice);
      if (r.files) {
        const next = { ...files, ...r.files };
        if (r.folderSlot !== undefined && r.error)
          delete next[r.folderSlot === 0 ? 'workbook' : 'previous'];
        replace(r.folderSlot === undefined && (r.folders || r.error) ? r.files : next);
      }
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
  function change(next: InputMode) {
    if (next === mode) return;
    replace({});
    setError('');
    onMode(next);
  }
  const slots = (['workbook', 'previous'] as const).map((role) => ({
    role,
    label: t(labels[role]),
    file: files[role],
    invalid: !!errors[role],
  }));
  function suggest(choose: boolean, slot?: number) {
    action.mutate(() => window.inspect.folder({ project, choose, slot }));
  }
  const running = busy && step === 2 && !result;
  const feedback = error ? (
    <p role="alert">{message(error)}</p>
  ) : running ? (
    <>
      <span role="status">
        {t(stages[status?.stage ?? 'checking'])}…{' '}
        {status?.percent !== undefined ? status.percent + '%' : ''}
      </span>
      <StopReply onStop={() => void window.inspect.stop({})} />
    </>
  ) : saved ? (
    <span role="status">{t('Document saved.')}</span>
  ) : null;
  if (result)
    return (
      <RunResults
        name={card.name}
        outputs={[result]}
        busy={busy}
        back={back}
        onReturn={() => {
          setResult('');
          setSaved(false);
          setError('');
        }}
        onSave={() => action.mutate(() => window.inspect.save({}))}
        feedback={feedback}
      />
    );
  return (
    <GuidedRun
      name={card.name}
      hint={t('Confirm the source files and date before you run.')}
      busy={busy}
      back={back}
      step={step}
      slots={slots}
      method={{ mode, onChange: change }}
      running={running}
      feedback={feedback}
      onSubmit={() =>
        void handleSubmit(
          (data) => {
            if (step === 1) setStep(2);
            else action.mutate(() => window.inspect.run({ project, ...data }));
          },
          (invalid) => {
            if (invalid.workbook || invalid.previous) setStep(1);
          },
        )()
      }
      onReturn={() => {
        setError('');
        setStep(1);
      }}
      details={
        <label className="stacked-label">
          {t('Report date')}
          <input
            type="date"
            aria-description={reportDate}
            aria-invalid={!!errors.date}
            {...register('date')}
          />
          {locale === 'hr' && reportDate && (
            <span className="hint">{calendarDate(reportDate, locale)}</span>
          )}
          {errors.date && (
            <span role="alert" className="field-error">
              {t('Choose a valid date.')}
            </span>
          )}
        </label>
      }
    >
      {mode === 'folder' && (
        <FolderActions
          folders={folders}
          shared
          find={() => suggest(false)}
          choose={() => suggest(true)}
        />
      )}
      <div className="file-list">
        {slots.map(({ role, label, file, invalid }, i) => (
          <RunFile
            key={role}
            folder={
              mode === 'folder'
                ? { name: folders[i] ?? '', choose: () => suggest(true, i) }
                : undefined
            }
            label={label}
            file={file}
            expected={role === 'workbook' ? 'report.xlsx' : 'report.docx'}
            pick={() => action.mutate(() => window.inspect.file({ role }))}
            error={
              invalid
                ? t(
                    role === 'workbook'
                      ? 'Choose the Excel workbook.'
                      : 'Choose the Word template.',
                  )
                : undefined
            }
          />
        ))}
      </div>
      {mode === 'folder' && (
        <p className="hint">
          {t(
            'We suggest the most recently modified workbook and Word template. You can replace either file.',
          )}
        </p>
      )}
    </GuidedRun>
  );
}
