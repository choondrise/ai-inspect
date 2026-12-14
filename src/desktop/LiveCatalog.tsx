import { useLanguage } from '../shared/language';
import { Catalog } from '../features/workflows/Catalog';
import type { Workflow } from '../features/workflows/model';
import type { Card, Reply } from './contract';
import type { SavedCard } from './workflow';
import type { Task } from './useOperation';
import { Feedback } from './Results';

function presentation(c: SavedCard | Card): Workflow {
  if ('project' in c)
    return {
      ...c,
      id: c.project,
      icon: c.icon ?? 'Document',
      iconColor: c.iconColor ?? 'Blue',
      source: 'Built-in',
      version: c.version ?? '',
      type: 'report',
      inputs: '',
      inputRoles: [],
      outputs: [],
    };
  return {
    id: c.id,
    name: c.name,
    description: c.description ?? c.conditions.slice(0, 2000),
    icon: c.icon ?? 'Layers',
    iconColor: c.iconColor ?? 'Blue',
    source: 'Published',
    version: String(c.version),
    type: 'text',
    inputs: '',
    inputRoles: [],
    outputs: [],
  };
}

export function LiveCatalog({
  data,
  query,
  search,
  busy,
  pending,
  refresh,
  fresh,
  task,
  select,
  choose,
}: {
  data: Reply;
  query: string;
  search: (value: string) => void;
  busy: boolean;
  pending: boolean;
  refresh: () => void;
  fresh: () => void;
  task: Task;
  select: (card: Card) => void;
  choose: (card: SavedCard) => void;
}) {
  const { t, countLabel } = useLanguage();
  const cards = new Map((data.catalog ?? []).map((card) => [String(card.project), card]));
  const saved = new Map((data.custom ?? []).map((card) => [card.id, card]));
  const locked = busy || pending;
  return (
    <main className="app-main">
      <Catalog
        list={[...cards.values(), ...saved.values()].map(presentation)}
        tiles={false}
        query={query}
        onSearch={search}
        onRefresh={refresh}
        refreshState={busy ? 'refreshing' : 'idle'}
        onAuthor={fresh}
        live={{
          locked,
          runLocked: locked || !!data.busy,
          authoring: !!data.authoring,
          metadata: !!data.metadataSupported,
          source: (w) =>
            cards.get(w.id)?.source ?? (saved.has(w.id) ? t('Published') : t('Server')),
          summary: (w) => {
            const custom = saved.get(w.id);
            return custom
              ? {
                  inputs: countLabel(custom.inputs.length, 'input'),
                  outputs: countLabel(custom.outputs.length, 'output'),
                }
              : { inputs: 'Excel + Word', outputs: 'Word' };
          },
          status: (
            <>
              {data.busy && (
                <p role="status">{t('Another workflow is running. Refresh when it finishes.')}</p>
              )}
              <Feedback task={task} />
            </>
          ),
        }}
        onSelect={(w) => {
          const card = cards.get(w.id);
          if (card) select(card);
          const custom = saved.get(w.id);
          if (custom) {
            task.reset();
            choose(custom);
          }
        }}
        onDelete={
          data.deletionSupported
            ? (w) => {
                const card = cards.get(w.id);
                const custom = saved.get(w.id);
                if (card) task.run({ kind: 'delete', target: { project: card.project } }, refresh);
                else if (custom)
                  task.run(
                    { kind: 'delete', target: { id: custom.id, version: custom.version } },
                    refresh,
                  );
              }
            : undefined
        }
        onEdit={(w) =>
          task.run(
            {
              kind: 'edit',
              id: w.id,
              details: {
                name: w.name,
                description: w.description,
                icon: w.icon!,
                iconColor: w.iconColor!,
              },
            },
            refresh,
          )
        }
      />
    </main>
  );
}
