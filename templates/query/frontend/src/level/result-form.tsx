// Records a result, on the Level page and for Lv0 on the setup screen, and says beside the button how it went.
// Unlike the kit's LevelResultEntry the level can be chosen: it follows the measured date
// until it is chosen by hand, so a value measured on December 31 and entered on January 1 lands on the level it belongs to, and a
// past level can be completed late (project-standards #1793, ADR-0032 section 4).
import { type FormEvent, useState } from 'react';

import { levelName } from '../components/goal-level/level-format';
import { LevelStatusBadge } from '../components/goal-level/level-status';
import { Button } from '../components/ui/button';
import { DateField } from '../components/ui/date-field';
import { isDate } from '../components/ui/date-fields';
import { FieldError } from '../components/ui/field';
import { invalidProps } from '../components/ui/field-props';
import { Label } from '../components/ui/label';
import { NativeSelect } from '../components/ui/native-select';
import { Notice } from '../components/ui/notice';
import { NumberInput } from '../components/ui/number-input';
import { apiKey, useApiMutation } from '../lib/query';
import { useNotice } from '../lib/use-notice';
import { LEVEL_PATH, levelOn, type LevelMetric, type LevelView, previewStatus } from './level-model';

type NewResult = { level: number; value: number; date: string };

/** `level` fixes the level and hides the choice. */
export function ResultForm({ view, metric, level: fixedLevel }: { view: LevelView; metric: LevelMetric; level?: number }) {
  const id = `result-${metric.id}`;
  const [value, setValue] = useState('');
  const [date, setDate] = useState(view.today);
  const [chosen, setChosen] = useState<number | null>(null);
  const [errors, setErrors] = useState<{ value?: string | undefined; date?: string | undefined }>({});
  const { notice, status, error, clear } = useNotice();
  const record = useApiMutation<unknown, NewResult>((r) => ({ path: `${LEVEL_PATH}/results`, body: { metricId: metric.id, level: r.level, value: r.value, measuredOn: r.date } }), {
    invalidate: [apiKey(LEVEL_PATH)],
    onSuccess: (_, r) => {
      // The next result starts from its own date again, not from the level chosen for this one.
      setValue('');
      setChosen(null);
      status(`Result saved for ${levelName(r.level)}.`);
    },
    onError: error,
  });
  const level = fixedLevel ?? chosen ?? (isDate(date) ? levelOn(view, date) : view.currentLevel);
  const number = value.trim() === '' ? Number.NaN : Number(value);
  const preview = Number.isFinite(number) ? previewStatus(view, metric, level, number) : null;
  const unit = metric.unit || 'value';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = {
      value: Number.isFinite(number) ? undefined : 'Enter a number.',
      date: !isDate(date) ? 'Enter a date as YYYY-MM-DD.' : date > view.today ? 'The measured day cannot be in the future.' : undefined,
    };
    setErrors(next);
    clear();
    if (next.value || next.date) return;
    record.mutate({ level, value: number, date });
  };

  return (
    <form aria-label={`Record a result of ${metric.label}`} noValidate onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span aria-hidden className="text-body-sm font-medium">
          {metric.label} ({unit})
        </span>
        <NumberInput label={`${metric.label} in ${unit}`} value={value} onValueChange={setValue} step={metric.roundingUnit ?? 1} {...invalidProps(`${id}-value`, errors.value)} />
        <FieldError name={`${id}-value`}>{errors.value}</FieldError>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-date`}>Measured on</Label>
          <DateField id={`${id}-date`} label="Measured on" value={date} onValueChange={setDate} max={view.today} {...invalidProps(`${id}-date`, errors.date)} />
          <FieldError name={`${id}-date`}>{errors.date}</FieldError>
        </div>
        {fixedLevel === undefined && (
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-level`}>For level</Label>
            <NativeSelect id={`${id}-level`} value={level} onChange={(e) => setChosen(Number(e.target.value))}>
              {view.ladder.slice(0, view.currentLevel + 1).map((row) => (
                <option key={row.level} value={row.level}>
                  {levelName(row.level)}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body-sm text-muted-foreground" aria-live="polite">
          {preview ? (
            <span className="inline-flex items-center gap-2">
              This result would be <LevelStatusBadge status={preview} />
            </span>
          ) : (
            view.fixed && 'Enter a value to see its status.'
          )}
        </p>
        <Button type="submit" disabled={record.isPending}>
          Save result
        </Button>
      </div>
      <Notice notice={notice} />
    </form>
  );
}
