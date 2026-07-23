import { LockKeyhole } from 'lucide-react';
import type { AchievementBadge } from '../../types';
import { ProgressBar } from '../common/ProgressBar';

const categoryClass = {
  study: 'blue',
  play: 'orange',
  community: 'amber',
  project: 'purple',
  career: 'green',
  balance: 'gold',
  evidence: 'green',
} as const;

export function AchievementCard({ badge }: { badge: AchievementBadge }) {
  const tone = categoryClass[badge.category];

  return (
    <article
      className={`achievement-card achievement-card--${tone} ${
        badge.unlocked ? 'is-unlocked' : 'is-locked'
      }`}
    >
      <div className="achievement-card__visual">
        <div className="achievement-card__ring">
          {badge.unlocked ? (
            <span>{badge.icon}</span>
          ) : (
            <LockKeyhole size={28} />
          )}
        </div>
        <span className="achievement-card__tier">{badge.tier}</span>
      </div>
      <div className="achievement-card__body">
        <span className={`category-pill category-pill--${badge.category}`}>
          {badge.category.toUpperCase()}
        </span>
        <h3>{badge.title}</h3>
        <p>{badge.description}</p>
        <ProgressBar
          value={badge.progress}
          max={badge.total}
          compact
          tone={tone === 'gold' || tone === 'amber' ? 'orange' : tone === 'green' ? 'green' : tone === 'purple' ? 'purple' : 'blue'}
        />
        <div className="achievement-card__footer">
          <span>{badge.requirementLabel}</span>
          <strong>
            {Math.min(badge.progress, badge.total)}/{badge.total}
          </strong>
        </div>
      </div>
    </article>
  );
}
