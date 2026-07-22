interface ProgressBarProps {
  value: number;
  max?: number;
  label?: string;
  tone?: 'orange' | 'blue' | 'purple' | 'green';
  compact?: boolean;
}

export function ProgressBar({
  value,
  max = 100,
  label,
  tone = 'orange',
  compact = false,
}: ProgressBarProps) {
  const percent = Math.min(100, Math.max(0, (value / max) * 100));

  return (
    <div className={`progress ${compact ? 'progress--compact' : ''}`}>
      {label && (
        <div className="progress__label">
          <span>{label}</span>
          <strong>{Math.round(percent)}%</strong>
        </div>
      )}
      <div className="progress__track">
        <div
          className={`progress__fill progress__fill--${tone}`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
