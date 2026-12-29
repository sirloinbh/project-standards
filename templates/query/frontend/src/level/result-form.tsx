// Records a result on the Level page. Unlike the kit's LevelResultEntry the level can be chosen: it follows the measured date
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
import { NumberInput } from '../components/ui/number-input';
import { levelOn, type LevelMetric, type LevelView, previewStatus } from './level-model';

export type NewResult = { level: number; value: number; date: string };

export function ResultForm({ view, metric, busy, onSubmit }: { view: LevelView; metric: LevelMetric; busy: boolean; onSubmit: (result: NewResult) => void }) {
  const [value, setValue] = useState('');
  const [date, setDate] = useState(view.today);
  const [chosen, setChosen] = useState<number | null>(null);
  const [errors, setErrors] = useState<{ value?: string | undefined; date?: string | undefined }>({});
  const level = chosen ?? (isDate(date) ? levelOn(view, date) : view.currentLevel);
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
    if (next.value || next.date) return;
    onSubmit({ level, value: number, date });
  };

  return (
    <form aria-label={`Record a result of ${metric.label}`} noValidate onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span aria-hidden className="text-body-sm font-medium">
          {metric.label} ({unit})
        </span>
        <NumberInput label={`${metric.label} in ${unit}`} value={value} onValueChange={setValue} step={metric.roundingUnit ?? 1} {...invalidProps('result-value', errors.value)} />
        <FieldError name="result-value">{errors.value}</FieldError>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="result-date">Measured on</Label>
          <DateField id="result-date" label="Measured on" value={date} onValueChange={setDate} max={view.today} {...invalidProps('result-date', errors.date)} />
          <FieldError name="result-date">{errors.date}</FieldError>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="result-level">For level</Label>
          <NativeSelect id="result-level" value={level} onChange={(e) => setChosen(Number(e.target.value))}>
            {view.ladder.slice(0, view.currentLevel + 1).map((row) => (
              <option key={row.level} value={row.level}>
                {levelName(row.level)}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body-sm text-muted-foreground" aria-live="polite">
          {preview ? (
            <span className="inline-flex items-center gap-2">
              This result would be <LevelStatusBadge status={preview} />
            </span>
          ) : (
            'Enter a value to see its status.'
          )}
        </p>
        <Button type="submit" disabled={busy}>
          Save result
        </Button>
      </div>
    </form>
  );
}
