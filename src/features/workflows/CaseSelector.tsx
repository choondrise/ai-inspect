import { Check, CircleAlert, Plus, Trash2 } from 'lucide-react';
import { useLanguage } from '../../shared/language';
import { Button } from '../../shared/ui';
import './trial-cases.css';

export function CaseSelector({
  current,
  select,
  states,
  edit,
}: {
  current: number;
  select: (index: number) => void;
  states: boolean[];
  edit?: { add: () => void; remove: () => void; submitted: boolean };
}) {
  const { t } = useLanguage();
  const total = states.length;
  const passed = states.filter(Boolean).length;
  return (
    <div className="case-picker" role="group" aria-label={t('Test cases')}>
      <div className="case-head">
        <strong>
          {edit ? t('Test cases') : passed + ' ' + t('of') + ' ' + total + ' ' + t('cases passed')}
        </strong>
        {total > 1 && (
          <div className="case-list">
            {states.map((valid, i) => {
              const label = t('Case') + ' ' + (i + 1);
              const warn = !valid && (!edit || edit.submitted);
              const status = edit
                ? valid
                  ? t('Ready')
                  : t('Needs files')
                : valid
                  ? t('Passed')
                  : t('Mismatch');
              return (
                <Button
                  key={label}
                  aria-label={label}
                  title={status}
                  aria-description={status}
                  aria-pressed={i === current}
                  data-warn={warn}
                  onClick={() => select(i)}
                >
                  {valid ? <Check size={16} /> : warn ? <CircleAlert size={16} /> : null}
                  {label}
                </Button>
              );
            })}
          </div>
        )}
        {edit && (
          <div className="case-edit">
            {total > 1 && (
              <Button tone="quiet" onClick={edit.remove}>
                <Trash2 size={15} />
                {t('Remove case')}
              </Button>
            )}
            <Button onClick={edit.add} disabled={total >= 10}>
              <Plus size={16} />
              {t('Add test case')}
            </Button>
          </div>
        )}
      </div>
      {edit && total > 1 && (
        <p className="hint">
          {t('Choose different inputs for each case. The same checks apply to all cases.')}
        </p>
      )}
    </div>
  );
}
