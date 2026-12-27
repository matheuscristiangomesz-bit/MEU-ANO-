interface ProgressBarProps {
  label: string;
  percent: number;
  valueText?: string;
  colorClass?: string;
}

export function ProgressBar({
  label,
  percent,
  valueText,
  colorClass = 'bg-[#38BDF8]',
}: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const display = valueText ?? `${Math.round(percent || 0)}%`;

  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-[#CBD5E1] truncate">{label}</span>
        <span className="font-mono text-xs font-semibold text-[#F8FAFC] tabular-nums shrink-0">
          {display}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={Math.round(clamped)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="w-full h-2 rounded-full bg-[#0F172A] overflow-hidden"
      >
        <div
          className={`h-full rounded-full transition-all duration-200 ${colorClass}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
