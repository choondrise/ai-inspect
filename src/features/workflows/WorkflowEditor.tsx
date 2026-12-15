import { useLanguage } from '../../shared/language';
import { zodResolver } from '@hookform/resolvers/zod';
import { ClipboardCheck, FileText, FolderOpen, Images, Layers3, Sheet } from 'lucide-react';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button } from '../../shared/ui';
import { AppDialog } from './AppDialog';
import { workflowDetails, type Workflow, type WorkflowDetails } from './model';
import './workflow-editor.css';

const icons = {
  Document: FileText,
  Layers: Layers3,
  Spreadsheet: Sheet,
  Checklist: ClipboardCheck,
  Folder: FolderOpen,
  Images,
};

function appearance(workflow: Workflow) {
  return {
    icon: workflow.icon ?? (workflow.type === 'report' ? 'Document' : 'Layers'),
    iconColor: workflow.iconColor ?? 'Blue',
  } satisfies Pick<WorkflowDetails, 'icon' | 'iconColor'>;
}

export function WorkflowIcon({ workflow }: { workflow: Workflow }) {
  const { icon, iconColor } = appearance(workflow);
  const Icon = icons[icon];
  return (
    <span className="workflow-icon" data-icon={icon} data-color={iconColor} aria-hidden="true">
      <Icon size={22} />
    </span>
  );
}

export function WorkflowEditor({
  workflow,
  onClose,
  onSave,
  deletion,
}: {
  workflow: Workflow;
  onClose: () => void;
  onSave: (workflow: Workflow) => void;
  deletion?: { name: string; shared: boolean; confirm: () => void } | undefined;
}) {
  const { t, message } = useLanguage();
  const id = useId();
  const [confirming, setConfirming] = useState(false);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<WorkflowDetails>({
    resolver: zodResolver(workflowDetails),
    defaultValues: {
      name: workflow.name,
      description: workflow.description,
      ...appearance(workflow),
    },
  });
  const [icon, iconColor] = watch(['icon', 'iconColor']);

  function save(details: WorkflowDetails) {
    onClose();
    onSave({ ...workflow, ...details });
  }

  if (confirming && deletion) {
    const cancel = () => setConfirming(false);
    return (
      <AppDialog
        key="confirm"
        className="workflow-editor"
        label={id}
        description={id + '-warning'}
        onClose={cancel}
      >
        <h2 id={id}>{t('Delete workflow?')}</h2>
        <p id={id + '-warning'}>
          <strong>“{deletion.name}”</strong>{' '}
          {deletion.shared
            ? t('will be removed for everyone on this server. You cannot undo this in the app.')
            : t('will be removed from this preview until you reload it.')}
        </p>
        <div className="form-actions">
          <Button onClick={cancel}>{t('Cancel')}</Button>
          <Button className="delete-workflow" onClick={deletion.confirm}>
            {t('Delete')}
          </Button>
        </div>
      </AppDialog>
    );
  }

  return (
    <AppDialog className="workflow-editor" label={id} onClose={onClose}>
      <form
        noValidate
        onSubmit={(event) => {
          void handleSubmit(save)(event);
        }}
      >
        <h2 id={id}>{t('Edit workflow')}</h2>
        <div className="editor-fields">
          {(errors.name || errors.description) && (
            <div role="alert" className="field-error">
              {t('Complete the highlighted fields to save your changes.')}
            </div>
          )}
          <div className="stacked-label">
            <label htmlFor={id + '-name'}>{t('Name')}</label>
            <input
              id={id + '-name'}
              type="text"
              autoComplete="off"
              required
              {...register('name')}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name && id + '-name-error'}
            />
            {errors.name && (
              <span className="field-error" id={id + '-name-error'}>
                {message(errors.name.message)}
              </span>
            )}
          </div>
          <div className="stacked-label">
            <label htmlFor={id + '-description'}>{t('Description')}</label>
            <textarea
              id={id + '-description'}
              rows={3}
              autoComplete="off"
              required
              {...register('description')}
              aria-invalid={Boolean(errors.description)}
              aria-describedby={errors.description && id + '-description-error'}
            />
            {errors.description && (
              <span className="field-error" id={id + '-description-error'}>
                {message(errors.description.message)}
              </span>
            )}
          </div>
          {(['icon', 'iconColor'] as const).map((field) => (
            <fieldset className="appearance-picker" key={field}>
              <legend>
                {field === 'icon' ? t('Icon') : t('Icon color')}{' '}
                <span aria-hidden="true">{t(field === 'icon' ? icon : iconColor)}</span>
              </legend>
              <div>
                {workflowDetails.shape[field].options.map((option) => (
                  <label key={option} title={t(option)}>
                    <input
                      type="radio"
                      {...register(field)}
                      value={option}
                      aria-label={t(option)}
                    />
                    <WorkflowIcon workflow={{ ...workflow, icon, iconColor, [field]: option }} />
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <div className="form-actions setup-actions">
          {deletion && (
            <Button
              className="delete-workflow"
              tone="quiet"
              aria-haspopup="dialog"
              onClick={() => setConfirming(true)}
            >
              {t('Delete workflow')}
            </Button>
          )}
          <Button onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" tone="primary">
            {t('Save changes')}
          </Button>
        </div>
      </form>
    </AppDialog>
  );
}
