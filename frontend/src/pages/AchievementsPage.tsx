import { BookOpen, Gamepad2, Sparkles, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AchievementCard } from '../components/achievements/AchievementCard';
import { FeaturedAchievement } from '../components/dashboard/FeaturedAchievement';
import { MetricCard } from '../components/dashboard/MetricCard';
import { TierCard } from '../components/dashboard/TierCard';
import { useApp } from '../contexts/AppContext';

const filters = ['전체', 'PLAY', 'STUDY', 'CREW', 'PROJECT', 'CAREER'] as const;

export function AchievementsPage() {
  const { state, achievements, tier, searchTerm, userProgress, dataLoading, dataError, refreshServerData } = useApp();
  const [filter, setFilter] = useState<(typeof filters)[number]>('전체');

  const featured = state.experiences.find((card) => card.title === '세종 탐험가') ?? state.experiences[0];
  const totalPoints = userProgress?.total_points ?? 0;
  const unlockedCount = achievements.filter((badge) => badge.unlocked).length;

  const filtered = useMemo(() => {
    const filterMap = {
      PLAY: 'play',
      STUDY: 'study',
      CREW: 'community',
      PROJECT: 'project',
      CAREER: 'career',
    } as const;

    return achievements.filter((badge) => {
      const categoryMatch =
        filter === '전체' || badge.category === filterMap[filter as keyof typeof filterMap];
      const query = searchTerm.trim().toLowerCase();
      const searchMatch =
        !query ||
        badge.title.toLowerCase().includes(query) ||
        badge.description.toLowerCase().includes(query);
      return categoryMatch && searchMatch;
    });
  }, [achievements, filter, searchTerm]);

  return (
    <div className="page-stack">
      {dataError && (
        <section className="data-error-banner" role="alert">
          <span>{dataError}</span>
          <button onClick={() => void refreshServerData()}>다시 불러오기</button>
        </section>
      )}
      {dataLoading && <p className="data-loading" role="status">서버에서 업적을 계산하는 중입니다.</p>}
      <div className="filter-tabs" role="tablist" aria-label="업적 분류">
        {filters.map((item) => (
          <button
            key={item}
            className={filter === item ? 'is-active' : ''}
            onClick={() => setFilter(item)}
          >
            {item === 'PLAY' && <Gamepad2 size={14} />}
            {item === 'STUDY' && <BookOpen size={14} />}
            {item === 'CREW' && <Sparkles size={14} />}
            {item === 'PROJECT' && <Star size={14} />}
            {item}
          </button>
        ))}
      </div>

      <section className="achievement-hero-grid">
        {featured && <FeaturedAchievement card={featured} />}
        <TierCard tier={tier} points={totalPoints} />
      </section>

      <section className="metric-grid">
        <MetricCard
          icon={<Gamepad2 size={22} />}
          label="플레이 업적"
          value={state.experiences.filter((card) => card.category === 'play').length}
          caption="확정된 경험 기준"
          tone="orange"
        />
        <MetricCard
          icon={<BookOpen size={22} />}
          label="스터디 업적"
          value={state.experiences.filter((card) => card.category === 'study').length}
          caption="확정된 경험 기준"
          tone="blue"
        />
        <MetricCard
          icon={<Star size={22} />}
          label="해제한 업적"
          value={unlockedCount}
          caption={`전체 ${achievements.length}개 중`}
          tone="gold"
        />
        <MetricCard
          icon={<Sparkles size={22} />}
          label="경험 점수"
          value={totalPoints}
          caption="서버 원장 기준"
          tone="purple"
        />
      </section>

      <section className="content-section">
        <div className="section-heading">
          <div>
            <h2>나의 업적 컬렉션</h2>
            <span>
              {unlockedCount} / {achievements.length}
            </span>
          </div>
          <p>경험 카드가 쌓이면 조건을 충족한 업적이 자동으로 열립니다.</p>
        </div>

        <div className="achievement-grid">
          {filtered.map((badge) => (
            <AchievementCard key={badge.id} badge={badge} />
          ))}
        </div>
      </section>
    </div>
  );
}
