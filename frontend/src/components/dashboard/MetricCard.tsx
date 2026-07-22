import type { ReactNode } from 'react';

interface MetricCardProps {
  icon: ReactNode;
  label: string;
  value: string | number;
  caption: string;
  tone: 'orange' | 'blue' | 'gold' | 'purple';
}

export function MetricCard({ icon, label, value, caption, tone }: MetricCardProps) {
  return (
    <article className="metric-card">
      <span className={`metric-card__icon metric-card__icon--${tone}`}>{icon}</span>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{caption}</small>
      </div>
      <span className="metric-card__arrow">›</span>
    </article>
  );
}
