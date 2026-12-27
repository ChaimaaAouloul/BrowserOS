import { X } from 'lucide-react';
import { Button } from './index';

export interface Step {
  text: string;
  done: boolean;
}
/** Writes the smaller steps of a task or a card. `ticks` also lets them be ticked here. */
export function StepsField({
  steps = [],
  onChange,
  ticks,
}: {
  steps?: Step[];
  onChange: (steps: Step[]) => void;
  ticks?: boolean;
}) {
  const patch = (i: number, p: Partial<Step>) =>
    onChange(steps.map((x, k) => (k === i ? { ...x, ...p } : x)));
  return (
    <div className="grid gap-1 text-sm">
      <span className="text-muted">Smaller steps</span>
      {steps.map((s, i) => (
        <div key={i} className="flex items-center gap-1">
          {ticks && (
            <input
              type="checkbox"
              className="me-1 size-5 flex-none accent-accent"
              aria-label={`Step ${i + 1} is done`}
              checked={s.done}
              onChange={(e) => patch(i, { done: e.target.checked })}
            />
          )}
          <input
            className="field min-w-0 flex-1"
            aria-label={`Step ${i + 1}`}
            autoFocus={!s.text}
            value={s.text}
            onChange={(e) => patch(i, { text: e.target.value })}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || !s.text.trim()) return;
              e.preventDefault();
              onChange([...steps.slice(0, i + 1), { text: '', done: false }, ...steps.slice(i + 1)]);
            }}
          />
          <Button
            tone="ghost"
            aria-label={`Delete step ${i + 1}`}
            icon={<X size={15} />}
            onClick={() => onChange(steps.filter((_, k) => k !== i))}
          />
        </div>
      ))}
      <Button className="justify-self-start" onClick={() => onChange([...steps, { text: '', done: false }])}>
        Add a step
      </Button>
    </div>
  );
}
