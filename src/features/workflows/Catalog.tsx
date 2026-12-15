import {
  ArrowRight,
  ChevronRight,
  FolderOpen,
  Pencil,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { useRef, useState } from 'react';

import { useLanguage } from '../../shared/language';
import { demoName } from './demoLabels';
import { Button } from '../../shared/ui';
import { outputFormats, type Workflow } from './model';
import { WorkflowEditor, WorkflowIcon } from './WorkflowEditor';

export type RefreshState = 'idle' | 'refreshing' | 'updated' | 'current';

export function Catalog({
  live,
  list,
  tiles,
  query,
  onSearch,
  onSelect,
  onEdit,
  onDelete,
  onAuthor,
  refreshState,
  onRefresh,
}: {
  live?: {
    locked: boolean;
    runLocked: boolean;
    authoring: boolean;
    metadata: boolean;
    source: (workflow: Workflow) => string;
    summary: (workflow: Workflow) => { inputs: string; outputs: string };
    status: import('react').ReactNode;
  };
  list: Workflow[];
  tiles: boolean;
  query: string;
  onSearch: (value: string) => void;
  onSelect: (workflow: Workflow) => void;
  onEdit: (workflow: Workflow) => void;
  onDelete?: ((workflow: Workflow) => void) | undefined;
  onAuthor: () => void;
  refreshState: RefreshState;
  onRefresh: () => void;
}) {
  const { t, locale, countLabel } = useLanguage();
  const hr = locale === 'hr';
  const display = (text: string) => (live ? text : demoName(text, locale));
  const source = (workflow: Workflow) =>
    live
      ? live.source(workflow)
      : workflow.source === 'Published'
        ? t('Published')
        : hr
          ? 'Ugrađeno'
          : 'Built-in';
  const [editing, setEditing] = useState<Workflow | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const matches = (workflow: Workflow) =>
    `${display(workflow.name)} ${display(workflow.description)} ${source(workflow)}`
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  const shown = list.filter(matches);
  return (
    <>
      <div className="app-heading">
        <div>
          <h2>{t('Workflows')}</h2>
        </div>
      </div>
      <div className="catalog-tools">
        <label className="search">
          <Search size={17} />
          <span className="sr-only">{t('Search workflows')}</span>
          <input
            ref={search}
            type="search"
            placeholder={t('Search workflows')}
            value={query}
            onChange={(event) => onSearch(event.target.value)}
          />
        </label>
        <div className="catalog-actions">
          <span className="hint catalog-count">{countLabel(shown.length, 'workflow')}</span>
          <Button
            className="button-icon"
            data-tour="refresh"
            aria-label={t('Refresh workflows')}
            title={t('Refresh workflows')}
            onClick={onRefresh}
            disabled={refreshState === 'refreshing'}
          >
            <RefreshCw
              className={refreshState === 'refreshing' ? 'spinner' : undefined}
              size={16}
              aria-hidden="true"
            />
          </Button>
          {(!live || live.authoring) && (
            <Button disabled={live?.locked} onClick={onAuthor}>
              <Sparkles size={16} /> {t('New workflow')}
            </Button>
          )}
        </div>
      </div>
      {live?.status}
      {refreshState !== 'idle' && (
        <p className="catalog-refresh hint" role="status">
          {refreshState === 'refreshing'
            ? hr
              ? 'Osvježavanje postupaka…'
              : 'Refreshing workflows…'
            : refreshState === 'updated'
              ? hr
                ? 'Dodan je jedan novi postupak.'
                : '1 new workflow added.'
              : hr
                ? 'Popis postupaka je ažuran.'
                : 'Workflows are up to date.'}
        </p>
      )}
      <div className={`catalog ${tiles ? 'catalog-tiles' : ''}`}>
        {shown.map((workflow) => (
          <article className="workflow" key={workflow.id}>
            <WorkflowIcon workflow={workflow} />
            <div className="workflow-description">
              <div className="workflow-name">
                <h3>{display(workflow.name)}</h3>
                <span className="tag">{source(workflow)}</span>
              </div>
              <p>{display(workflow.description)}</p>
              <small>
                {live ? live.summary(workflow).inputs : display(workflow.inputs)}{' '}
                <ArrowRight size={12} />{' '}
                {live
                  ? live.summary(workflow).outputs
                  : workflow.outputs.length > 3
                    ? countLabel(workflow.outputs.length, 'output')
                    : workflow.outputs.map((kind) => display(outputFormats[kind])).join(' + ')}{' '}
                {workflow.version && (
                  <>
                    <span>·</span> v{workflow.version}
                  </>
                )}
              </small>
            </div>
            <div className="workflow-actions">
              <Button
                className="button-icon"
                disabled={
                  live && (live.locked || (!live.metadata && workflow.source === 'Published'))
                }
                title={
                  live && !live.metadata && workflow.source === 'Published'
                    ? t('Update required')
                    : t('Edit workflow')
                }
                aria-label={`${t('Edit')} ${display(workflow.name)}`}
                aria-haspopup="dialog"
                onClick={() => setEditing(workflow)}
              >
                <Pencil size={16} aria-hidden="true" />
              </Button>
              <Button
                aria-label={`${t('Run')} ${display(workflow.name)}`}
                disabled={live?.runLocked}
                onClick={() => onSelect(workflow)}
              >
                {t('Run')} <ChevronRight size={15} />
              </Button>
            </div>
          </article>
        ))}
        {shown.length === 0 && (
          <div className="empty">
            <FolderOpen size={24} />
            <h3>
              {query
                ? t('No matching workflows')
                : live
                  ? t('No workflows available.')
                  : hr
                    ? 'Još nema postupaka'
                    : 'No workflows yet'}
            </h3>
            {(!live || query) && (
              <p>
                {query
                  ? t('Try a different search.')
                  : hr
                    ? 'Izradite postupak da biste ga dodali u katalog.'
                    : 'Create a workflow to add it to the catalog.'}
              </p>
            )}
            {query && <Button onClick={() => onSearch('')}>{t('Clear search')}</Button>}
          </div>
        )}
      </div>
      {editing && (
        <WorkflowEditor
          workflow={editing}
          deletion={
            onDelete && {
              name: display(editing.name),
              shared: Boolean(live),
              confirm: () => {
                setEditing(null);
                onDelete(editing);
                window.requestAnimationFrame(() => search.current?.focus());
              },
            }
          }
          onClose={() => setEditing(null)}
          onSave={(workflow) => {
            onEdit(workflow);
            if (!matches(workflow)) window.requestAnimationFrame(() => search.current?.focus());
          }}
        />
      )}
    </>
  );
}
