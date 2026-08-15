import {
  Award,
  BookOpen,
  BriefcaseBusiness,
  Crown,
  FileCheck2,
  Gamepad2,
  LockKeyhole,
  Search,
  Share2,
  Sparkles,
  Star,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../contexts/AppContext';
import {
  useAchievementsQuery,
  useExperiencesQuery,
  useUserProgressQuery,
} from '../hooks/useCampusData';
import { achievementCountsBySurface } from '../services/achievementPresentation';
import type { AchievementBadge, ActivityCategory } from '../types';
import '../styles/achievement-rank.css';
import '../styles/achievement-tier.css';

type Filter = 'all' | ActivityCategory | 'balance' | 'evidence';
type SortId = 'recent' | 'progress' | 'name';

const FILTERS: Array<{ label: string; value: Filter }> = [
  { label: 'ALL', value: 'all' },
  { label: 'STUDY', value: 'study' },
  { label: 'PLAY', value: 'play' },
  { label: 'CREW', value: 'community' },
  { label: 'PROJECT', value: 'project' },
  { label: 'CAREER', value: 'career' },
  { label: 'EVIDENCE', value: 'evidence' },
  { label: 'BALANCE', value: 'balance' },
];

const TIER_NAMES = {
  bronze: 'BRONZE',
  silver: 'SILVER',
  gold: 'GOLD',
  platinum: 'PLATINUM',
} as const;

const TIER_RANK = { bronze: 0, silver: 1, gold: 2, platinum: 3 } as const;

const ICONS: Record<string, LucideIcon> = {
  first_record: Star,
  study_master: BookOpen,
  play_explorer: Gamepad2,
  crew_connector: Users,
  project_maker: Sparkles,
  career_pathfinder: BriefcaseBusiness,
  evidence_collector: FileCheck2,
  open_sharer: Share2,
  balance_architect: Crown,
  balanced_campus: Award,
};

const EMPTY_BADGE: AchievementBadge = {
  id: 'loading',
  title: '업적 불러오는 중',
  description: '서버에서 업적 상태를 확인하고 있습니다.',
  category: 'balance',
  requirementLabel: '서버 확인 중',
  progress: 0,
  total: 1,
  tier: 'bronze',
  unlocked: false,
  icon: '✦',
};

function earnedTime(badge: AchievementBadge) {
  return badge.earnedAt ? Date.parse(badge.earnedAt) : 0;
}

export function AchievementsPage() {
  const { searchTerm, setSearchTerm, setCurrentPage } = useApp();
  const { data: badges = [] } = useAchievementsQuery();
  const { data: cards = [] } = useExperiencesQuery();
  const { data: progress = null } = useUserProgressQuery();
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<SortId>('recent');
  const points = progress?.total_points ?? 0;

  const ranked = useMemo(() => [...badges].sort((left, right) =>
    Number(right.unlocked) - Number(left.unlocked)
    || TIER_RANK[right.tier] - TIER_RANK[left.tier]
    || earnedTime(right) - earnedTime(left)
    || left.title.localeCompare(right.title)), [badges]);

  const representative = ranked.find((badge) => badge.unlocked) ?? ranked[0] ?? EMPTY_BADGE;
  const representativeArchive = cards.find(
    (card) => representative.category === 'balance'
      || representative.category === 'evidence'
      || card.category === representative.category,
  ) ?? cards[0];
  const completion = Math.min(100, Math.round(
    representative.progress / Math.max(1, representative.total) * 100,
  ));

  const shown = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase('ko-KR');
    return ranked
      .filter((badge) => filter === 'all' || badge.category === filter)
      .filter((badge) => !query
        || `${badge.title} ${badge.description}`.toLocaleLowerCase('ko-KR').includes(query))
      .sort((left, right) => {
        if (sort === 'name') return left.title.localeCompare(right.title);
        if (sort === 'progress') {
          return (right.progress / Math.max(1, right.total))
            - (left.progress / Math.max(1, left.total));
        }
        return earnedTime(right) - earnedTime(left)
          || Number(right.unlocked) - Number(left.unlocked)
          || left.title.localeCompare(right.title);
      });
  }, [filter, ranked, searchTerm, sort]);

  const earned = achievementCountsBySurface(badges).achievements;
  const representativeTier = representative.unlocked ? TIER_NAMES[representative.tier] : 'LOCKED';

  return (
    <div className="achievement-tier-page">
      <header className="achievement-tier-header">
        <div className="achievement-tier-header__title">
          <h1>Achievements</h1>
          <p>나의 대학생활이 트로피와 배지로 쌓인 공간</p>
        </div>
        <div className="achievement-tier-header__actions">
          <label className="achievement-tier-search">
            <Search size={15} />
            <span className="sr-only">업적 검색</span>
            <input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="업적 검색" />
          </label>
          <label className="achievement-tier-sort">
            <span className="sr-only">업적 정렬</span>
            <select value={sort} onChange={(event) => setSort(event.target.value as SortId)}>
              <option value="recent">최근 해제순</option>
              <option value="progress">달성률순</option>
              <option value="name">이름순</option>
            </select>
          </label>
        </div>
      </header>

      <div className="achievement-tabs-shell">
        <nav className="achievement-primary-tabs" aria-label="업적 페이지">
          <button type="button" className="is-active" aria-current="page">업적 보관소</button>
          <button type="button" onClick={() => setCurrentPage('ranking')}>랭킹</button>
        </nav>

        <div className="achievement-reference achievement-reference--embedded">
          <div className="achievement-filters" role="group" aria-label="업적 분류">
            {FILTERS.map((item) => (
              <button
                key={item.value}
                type="button"
                className={filter === item.value ? 'is-active' : ''}
                aria-pressed={filter === item.value}
                onClick={() => setFilter(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <section className="achievement-summary">
            <div className={`achievement-gold achievement-gold--${representativeTier.toLowerCase()}`}>
              <span>REPRESENTATIVE · {representativeTier}</span>
              <div className="achievement-medal">
                <i />
                <img src="/images/archive-achievement-medal.png" alt="대표 아카이브 업적" />
                <Crown size={24} />
              </div>
              <div>
                <strong>{representative.title}</strong>
                <small>{representativeArchive?.title ?? 'ARCHIVE EXPERIENCE'}</small>
              </div>
            </div>

            <div className="achievement-next">
              <span>서버 집계 달성 진행도</span>
              <strong>{representativeTier}</strong>
              <div><i style={{ width: `${completion}%` }} /></div>
              <small>
                {representative.progress} / {representative.total} · {points} EXPERIENCE POINT
              </small>
            </div>
          </section>

          <section className="achievement-badge-section">
            <header>
              <h2>업적 배지 컬렉션</h2>
              <span data-achievement-count="achievements">{earned} EARNED · {shown.length} BADGES</span>
            </header>

            {shown.length > 0 ? (
              <div className="achievement-badge-scroll">
                {shown.map((badge) => {
                  const Icon = ICONS[badge.id] ?? Award;
                  const tier = badge.unlocked ? TIER_NAMES[badge.tier] : 'LOCKED';
                  return (
                    <article
                      key={badge.id}
                      className={`achievement-badge achievement-badge--${badge.category} achievement-badge--grade-${tier.toLowerCase()} ${badge.unlocked ? 'is-earned' : 'is-locked'}`}
                    >
                      <div className="achievement-badge-icon">
                        {badge.unlocked ? <Icon size={27} /> : <LockKeyhole size={23} />}
                      </div>
                      <div>
                        <small>{tier}</small>
                        <h3>{badge.title}</h3>
                        <p>{badge.description}</p>
                        <span>{badge.progress} / {badge.total}</span>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="achievement-tier-empty">
                <Search size={24} />
                <strong>조건에 맞는 업적이 없습니다.</strong>
                <button type="button" onClick={() => { setFilter('all'); setSearchTerm(''); }}>필터 초기화</button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
