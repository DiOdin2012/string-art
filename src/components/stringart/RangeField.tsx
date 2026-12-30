type RangeFieldProps = {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  display?: string;
  hint?: string;
};

export function RangeField({ id, label, value, min, max, step, onChange, display, hint }: RangeFieldProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-4">
        <label htmlFor={id} className="text-sm font-medium text-foreground">{label}</label>
        <input
          type="number"
          aria-label={`${label}: valor numérico`}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(event) => {
            const next = event.target.valueAsNumber;
            if (Number.isFinite(next)) onChange(Math.max(min, Math.min(max, next)));
          }}
          className="h-9 w-28 rounded-lg border border-input bg-background px-2 text-right text-sm tabular-nums outline-hidden focus:ring-2 focus:ring-ring"
        />
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        className="h-2 w-full cursor-pointer accent-primary"
      />
      {hint && <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}
    </div>
  );
}
