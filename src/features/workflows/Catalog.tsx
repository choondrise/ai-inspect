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

import { Button } from '../../shared/ui';
import { outputFormats, type Workflow } from './model';
import { WorkflowEditor, WorkflowIcon } from './WorkflowEditor';

export type RefreshState = 'idle' | 'refreshing' | 'updated' | 'current';

export function Catalog({
  list,
  tiles,
  query,
  onSearch,
  onSelect,
  onEdit,
  onAuthor,
  refreshState,
  onRefresh,
}: {
  list: Workflow[];
  tiles: boolean;
  query: string;
  onSearch: (value: string) => void;
  onSelect: (workflow: Workflow) => void;
  onEdit: (workflow: Workflow) => void;
  onAuthor: () => void;
  refreshState: RefreshState;
  onRefresh: () => void;
}) {
  const [editing, setEditing] = useState<Workflow | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const matches = (workflow: Workflow) =>
    `${workflow.name} ${workflow.description} ${workflow.source}`
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  const shown = list.filter(matches);
  return (
    <>
      <div className="app-heading">
        <div>
          <h2>Workflows</h2>
        </div>
      </div>
      <div className="catalog-tools">
        <label className="search">
          <Search size={17} />
          <span className="sr-only">Search workflows</span>
          <input
            ref={search}
            type="search"
            placeholder="Search workflows"
            value={query}
            onChange={(event) => onSearch(event.target.value)}
          />
        </label>
        <div className="catalog-actions">
          <span className="hint catalog-count">
            {shown.length} {shown.length === 1 ? 'workflow' : 'workflows'}
          </span>
          <Button
            className="button-icon"
            aria-label="Refresh workflows"
            title="Refresh workflows"
            onClick={onRefresh}
            disabled={refreshState === 'refreshing'}
          >
            <RefreshCw
              className={refreshState === 'refreshing' ? 'spinner' : undefined}
              size={16}
              aria-hidden="true"
            />
          </Button>
          <Button onClick={onAuthor}>
            <Sparkles size={16} /> New workflow
          </Button>
        </div>
      </div>
      {refreshState !== 'idle' && (
        <p className="catalog-refresh hint" role="status">
          {refreshState === 'refreshing'
            ? 'Refreshing workflows…'
            : refreshState === 'updated'
              ? '1 new workflow added.'
              : 'Workflows are up to date.'}
        </p>
      )}
      <div className={`catalog ${tiles ? 'catalog-tiles' : ''}`}>
        {shown.map((workflow) => (
          <article className="workflow" key={workflow.id}>
            <WorkflowIcon workflow={workflow} />
            <div className="workflow-description">
              <div className="workflow-name">
                <h3>{workflow.name}</h3>
                <span className="tag">{workflow.source}</span>
              </div>
              <p>{workflow.description}</p>
              <small>
                {workflow.inputs} <ArrowRight size={12} />{' '}
                {workflow.outputs.length > 3
                  ? `${workflow.outputs.length} outputs`
                  : workflow.outputs.map((kind) => outputFormats[kind]).join(' + ')}{' '}
                <span>·</span> v{workflow.version}
              </small>
            </div>
            <div className="workflow-actions">
              <Button
                className="button-icon"
                title="Edit workflow"
                aria-label={`Edit ${workflow.name}`}
                aria-haspopup="dialog"
                onClick={() => setEditing(workflow)}
              >
                <Pencil size={16} aria-hidden="true" />
              </Button>
              <Button aria-label={`Run ${workflow.name}`} onClick={() => onSelect(workflow)}>
                Run <ChevronRight size={15} />
              </Button>
            </div>
          </article>
        ))}
        {shown.length === 0 && (
          <div className="empty">
            <FolderOpen size={24} />
            <h3>{query ? 'No matching workflows' : 'No workflows yet'}</h3>
            <p>
              {query ? 'Try a different search.' : 'Create a workflow to add it to the catalog.'}
            </p>
            {query && <Button onClick={() => onSearch('')}>Clear search</Button>}
          </div>
        )}
      </div>
      {editing && (
        <WorkflowEditor
          workflow={editing}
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
