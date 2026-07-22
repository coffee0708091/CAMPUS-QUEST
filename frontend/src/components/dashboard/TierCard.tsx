import { Sparkles } from 'lucide-react';
import type { getTier } from '../../services/achievementEngine';
import { ProgressBar } from '../common/ProgressBar';

export function TierCard({
  tier,
  points,
}: {
  tier: ReturnType<typeof getTier>;
  points: number;
}) {
  const current = points - tier.min;
  const range = tier.max - tier.min;

  return (
    <article className="tier-card">
      <div className="section-title-row">
        <div>
          <span className="eyebrow">다음 업적까지</span>
          <h3>나의 티어</h3>
        </div>
        <button>모두 보기 ›</button>
      </div>
      <div className="tier-emblem">
        <div className="tier-emblem__shield">{tier.level}</div>
      </div>
      <strong className="tier-card__name">{tier.name} Lv.{tier.level}</strong>
      <span className="tier-card__caption">스터디 업적 10개 달성 시 레벨업</span>
      <ProgressBar value={current} max={range} tone="blue" />
      <div className="tier-card__progress-label">
        <strong>{Math.max(0, current)}</strong>
        <span>/ {range} P</span>
      </div>
      <div className="tier-tip">
        <Sparkles size={16} />
        <span>
          <strong>힌트</strong> AI·자료구조 스터디를 기록하면 다음 티어에 더 빨리 도달할 수 있어요.
        </span>
      </div>
    </article>
  );
}
