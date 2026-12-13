import { useLanguage } from '../../shared/language';
import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronDown, ChevronRight, History, MoreHorizontal } from 'lucide-react';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '../../shared/ui';
import { AppDialog } from './AppDialog';
import { draftTitle, hasContent, type Draft } from './drafts';

const titleSchema = z.object({
  title: z.string().trim().min(1, 'Enter a draft name.').max(80, 'Use up to 80 characters.'),
});
type Actions = { onRename: (id: number, title: string) => void; onDelete: (id: number) => void };

function DraftDialog({
  draft,
  onRename,
  onDelete,
  onClose,
}: Actions & { draft: Draft; onClose: () => void }) {
  const { t, message } = useLanguage();
  const label = useId();
  const [deleting, setDeleting] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof titleSchema>>({
    resolver: zodResolver(titleSchema),
    defaultValues: { title: draftTitle(draft) },
  });
  return (
    <AppDialog key={String(deleting)} className="draft-dialog" label={label} onClose={onClose}>
      <h2 id={label}>{deleting ? t('Delete draft?') : t('Rename draft')}</h2>
      {deleting ? (
        <>
          <p>
            “{draftTitle(draft)}” {t('and its trial will be removed. This cannot be undone.')}
          </p>
          <div>
            <Button onClick={onClose}>{t('Cancel')}</Button>
            <Button
              className="delete-draft"
              onClick={() => {
                onClose();
                onDelete(draft.id);
              }}
            >
              {t('Delete draft')}
            </Button>
          </div>
        </>
      ) : (
        <form
          onSubmit={(event) =>
            void handleSubmit(({ title }) => {
              onRename(draft.id, title);
              onClose();
            })(event)
          }
        >
          <label>
            {t('Draft name')}
            <input
              {...register('title')}
              aria-invalid={Boolean(errors.title)}
              aria-describedby={errors.title ? label + '-error' : undefined}
            />
          </label>
          {errors.title && (
            <p role="alert" id={label + '-error'}>
              {message(errors.title.message)}
            </p>
          )}
          <div>
            <Button tone="quiet" className="delete-draft" onClick={() => setDeleting(true)}>
              {t('Delete draft')}
            </Button>
            <Button onClick={onClose}>{t('Cancel')}</Button>
            <Button tone="primary" type="submit">
              {t('Save changes')}
            </Button>
          </div>
        </form>
      )}
    </AppDialog>
  );
}

export function DraftHistory({
  drafts,
  collapsed,
  onExpand,
  active,
  onSelect,
  ...actions
}: Actions & {
  drafts: Draft[];
  collapsed: boolean;
  onExpand: () => void;
  active: boolean;
  onSelect: (draft: Draft) => void;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<number>();
  const id = useId();
  const entries = drafts.filter(hasContent);
  const edited = entries.find((item) => item.id === editing);
  return (
    <>
      <button
        className="history-toggle"
        type="button"
        aria-label={t('History')}
        title={collapsed ? t('History') : undefined}
        aria-expanded={open && !collapsed}
        aria-controls={id}
        onClick={() => {
          if (collapsed) onExpand();
          setOpen(collapsed || !open);
        }}
      >
        <History size={17} />
        {!collapsed && (
          <>
            {t('History')} {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
          </>
        )}
      </button>
      <div className="draft-list" hidden={collapsed || !open} id={id}>
        <p className="nav-caption">{t('Drafts')}</p>
        {!entries.length && <p>{t('No drafts yet')}</p>}
        {entries.map((item) => {
          const name = draftTitle(item);
          return (
            <div key={item.id}>
              <button
                type="button"
                title={name}
                aria-current={active && item === drafts[0] ? 'true' : undefined}
                onClick={() => onSelect(item)}
              >
                <span>{name}</span>
              </button>
              <button
                type="button"
                title={t('Rename or delete draft')}
                aria-label={t('Manage') + ' ' + name}
                onClick={() => setEditing(item.id)}
              >
                <MoreHorizontal size={16} />
              </button>
            </div>
          );
        })}
      </div>
      {edited && <DraftDialog {...actions} draft={edited} onClose={() => setEditing(undefined)} />}
    </>
  );
}
