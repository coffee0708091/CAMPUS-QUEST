import {
  ArrowRight,
  BookOpen,
  Check,
  Code2,
  Coffee,
  Compass,
  Diamond,
  Gamepad2,
  Grid3X3,
  List,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../contexts/AppContext';
import type { AchievementBadge, ActivityCategory } from '../types';
import '../styles/achievement-tier.css';

type FilterId = 'all' | 'study' | 'play' | 'participation' | 'explore' | 'progress' | 'diamond';
type SortId = 'recent' | 'progress' | 'name';
type TierName = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond';

interface TierAchievement {
  id: string;
  title: string;
  description: string;
  group: 'STUDY' | 'PLAY' | '참여' | '탐험';
  category: ActivityCategory;
  tier: TierName;
  nextTier?: TierName;
  current: number;
  total: number;
  updatedAt: string;
  completed?: boolean;
  icon: LucideIcon;
}

const FILTERS: Array<{ id: FilterId; label: string }> = [
  { id: 'all', label: '전체' },
  { id: 'study', label: 'STUDY' },
  { id: 'play', label: 'PLAY' },
  { id: 'participation', label: '참여' },
  { id: 'explore', label: '탐험' },
  { id: 'progress', label: 'Tier 진행 중' },
  { id: 'diamond', label: 'Diamond 달성' },
];

const TIER_ORDER: TierName[] = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond'];

function scaledProgress(badge: AchievementBadge | undefined, total: number, fallback: number) {
  if (!badge || badge.total === 0) return fallback;
  return Math.min(total, Math.round((badge.progress / badge.total) * total));
}

function buildTierAchievements(badges: AchievementBadge[]): TierAchievement[] {
  const byId = new Map(badges.map((badge) => [badge.id, badge]));

  return [
    {
      id: 'campus-cafe',
      title: '캠퍼스 카페 탐방',
      description: '카페 방문 기록',
      group: 'PLAY',
      category: 'play',
      tier: 'Silver',
      nextTier: 'Gold',
      current: scaledProgress(byId.get('play-explorer'), 10, 8),
      total: 10,
      updatedAt: '07.21',
      icon: Coffee,
    },
    {
      id: 'sejong-explorer',
      title: '세종 탐험가',
      description: '캠퍼스 명소 방문',
      group: '탐험',
      category: 'career',
      tier: 'Gold',
      nextTier: 'Platinum',
      current: scaledProgress(byId.get('career-pathfinder'), 20, 16),
      total: 20,
      updatedAt: '07.20',
      icon: MapPin,
    },
    {
      id: 'study-planner',
      title: '스터디 플래너',
      description: '스터디 목표 달성',
      group: 'STUDY',
      category: 'study',
      tier: 'Bronze',
      nextTier: 'Silver',
      current: scaledProgress(byId.get('study-master'), 10, 6),
      total: 10,
      updatedAt: '07.19',
      icon: BookOpen,
    },
    {
      id: 'participation-rookie',
      title: '참여 루키',
      description: '설문·이벤트 참여',
      group: '참여',
      category: 'community',
      tier: 'Silver',
      nextTier: 'Gold',
      current: scaledProgress(byId.get('open-sharer'), 10, 4),
      total: 10,
      updatedAt: '07.18',
      icon: Check,
    },
    {
      id: 'collaboration-maker',
      title: '협업 메이커',
      description: 'CREW 협업 활동',
      group: '참여',
      category: 'community',
      tier: 'Gold',
      nextTier: 'Platinum',
      current: scaledProgress(byId.get('crew-connector'), 20, 14),
      total: 20,
      updatedAt: '07.17',
      icon: Users,
    },
    {
      id: 'play-explorer-tier',
      title: '플레이 탐험가',
      description: 'PLAY 활동 기록',
      group: 'PLAY',
      category: 'play',
      tier: 'Platinum',
      nextTier: 'Diamond',
      current: scaledProgress(byId.get('play-explorer'), 30, 24),
      total: 30,
      updatedAt: '07.16',
      icon: Gamepad2,
    },
    {
      id: 'code-challenger',
      title: '코드 챌린저',
      description: '코드 챌린지 완주',
      group: 'STUDY',
      category: 'study',
      tier: 'Gold',
      nextTier: 'Platinum',
      current: scaledProgress(byId.get('project-maker'), 20, 16),
      total: 20,
      updatedAt: '07.15',
      icon: Code2,
    },
    {
      id: 'club-activist',
      title: '동아리 활동가',
      description: '동아리 활동 기록',
      group: '참여',
      category: 'community',
      tier: 'Diamond',
      current: 30,
      total: 30,
      updatedAt: '07.14',
      completed: true,
      icon: ShieldCheck,
    },
  ];
}

function TierMedallion({ tier, icon: Icon }: { tier: TierName; icon: LucideIcon }) {
  return (
    <span className={`achievement-tier-medallion achievement-tier-medallion--${tier.toLowerCase()}`} aria-hidden="true">
      <span><Icon size={20} strokeWidth={2.3} /></span>
    </span>
  );
}

function ProgressionCard({ item }: { item: TierAchievement }) {
  const percent = Math.min(100, Math.round((item.current / item.total) * 100));
  const remaining = Math.max(0, item.total - item.current);

  return (
    <article className={`achievement-progression-card achievement-progression-card--${item.tier.toLowerCase()} ${item.completed ? 'is-complete' : ''}`}>
      <header>
        <TierMedallion tier={item.tier} icon={item.icon} />
        <div>
          <span className={`achievement-progression-card__group achievement-progression-card__group--${item.category}`}>{item.group}</span>
          <h3>{item.title}</h3>
          <p>{item.description}</p>
        </div>
      </header>
      <div className="achievement-progression-card__tiers">
        <strong>{item.tier}</strong>
        <span>{item.completed ? '최고 등급' : `→ ${item.nextTier}`}</span>
      </div>
      <div className="achievement-progression-card__track" aria-label={`${item.current} / ${item.total}`}>
        <span style={{ width: `${percent}%` }} />
      </div>
      <div className="achievement-progression-card__progress">
        <strong>{item.current} / {item.total}</strong>
        <span>{item.completed ? 'Diamond 달성 완료' : `${item.nextTier}까지 ${remaining}회 남음`}</span>
      </div>
      <footer>
        <span>업데이트 {item.updatedAt}</span>
        <strong>{item.completed ? '달성' : '진행 중'}</strong>
      </footer>
    </article>
  );
}

export function AchievementsPage() {
  const { state, achievements, searchTerm, setSearchTerm, setCurrentPage } = useApp();
  const [filter, setFilter] = useState<FilterId>('all');
  const [sort, setSort] = useState<SortId>('recent');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const cards = useMemo(() => buildTierAchievements(achievements), [achievements]);
  const featured = state.experiences.find((card) => card.title === '세종 탐험가') ?? state.experiences[0];

  const filteredCards = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase('ko-KR');
    const result = cards.filter((card) => {
      const filterMatch =
        filter === 'all' ||
        (filter === 'study' && card.group === 'STUDY') ||
        (filter === 'play' && card.group === 'PLAY') ||
        (filter === 'participation' && card.group === '참여') ||
        (filter === 'explore' && card.group === '탐험') ||
        (filter === 'progress' && !card.completed) ||
        (filter === 'diamond' && card.completed);
      const searchMatch = !query || `${card.title} ${card.description} ${card.group}`.toLocaleLowerCase('ko-KR').includes(query);
      return filterMatch && searchMatch;
    });

    return result.sort((a, b) => {
      if (sort === 'name') return a.title.localeCompare(b.title, 'ko-KR');
      if (sort === 'progress') return (b.current / b.total) - (a.current / a.total);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [cards, filter, searchTerm, sort]);

  const completedCount = cards.filter((card) => card.completed).length;
  const progressingCount = cards.length - completedCount;

  return (
    <div className="achievement-tier-page">
      <header className="achievement-tier-header">
        <div className="achievement-tier-header__title">
          <h1>나의 업적 <Trophy size={24} aria-hidden="true" /></h1>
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
              <option value="recent">최신순</option>
              <option value="progress">달성률순</option>
              <option value="name">이름순</option>
            </select>
          </label>
          <button className="achievement-tier-ranking" type="button" onClick={() => setCurrentPage('ranking')} aria-label="랭킹 보기">
            <Trophy size={17} />
          </button>
        </div>
      </header>

      <div className="achievement-tier-filters" role="group" aria-label="업적 분류">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`${filter === item.id ? 'is-active' : ''} achievement-tier-filter--${item.id}`}
            aria-pressed={filter === item.id}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <section className="achievement-tier-spotlight">
        <article className="achievement-tier-hero">
          <div className="achievement-tier-hero__medal" aria-hidden="true">
            <span><Compass size={46} strokeWidth={1.8} /></span>
          </div>
          <div className="achievement-tier-hero__copy">
            <span><Sparkles size={13} /> Gold Tier</span>
            <h2>세종 탐험가</h2>
            <p>{featured?.summary ?? '캠퍼스 곳곳을 탐험하고 새로운 장소를 기록했어요.'}</p>
            <div>
              <strong>캠퍼스 명소 8곳 발견</strong>
              <span>획득일 {featured?.date?.replaceAll('-', '.') ?? '2026.07.20'}</span>
            </div>
          </div>
          <Sparkles className="achievement-tier-hero__spark achievement-tier-hero__spark--one" size={15} />
          <Sparkles className="achievement-tier-hero__spark achievement-tier-hero__spark--two" size={12} />
        </article>

        <article className="achievement-next-tier">
          <header><h2>다음 업그레이드까지</h2><button type="button" onClick={() => setFilter('progress')}>Tier 카드 보기 <ArrowRight size={13} /></button></header>
          <div className="achievement-next-tier__body">
            <TierMedallion tier="Platinum" icon={Diamond} />
            <div>
              <span>Gold → Platinum</span>
              <strong>8 / 10</strong>
              <div className="achievement-next-tier__track"><span /></div>
              <small>경험 2회만 더 기록하면 업그레이드!</small>
            </div>
          </div>
        </article>
      </section>

      <section className="achievement-growth">
        <header className="achievement-growth__header">
          <div><h2>나의 업적 성장 현황</h2><span>진행 중 {progressingCount} · Diamond {completedCount}</span></div>
          <div className="achievement-view-toggle" role="group" aria-label="업적 보기 방식">
            <button type="button" className={view === 'grid' ? 'is-active' : ''} onClick={() => setView('grid')} aria-label="그리드 보기" aria-pressed={view === 'grid'}><Grid3X3 size={14} /></button>
            <button type="button" className={view === 'list' ? 'is-active' : ''} onClick={() => setView('list')} aria-label="목록 보기" aria-pressed={view === 'list'}><List size={15} /></button>
          </div>
        </header>

        {filteredCards.length > 0 ? (
          <div className={`achievement-progression-grid ${view === 'list' ? 'is-list' : ''}`}>
            {filteredCards.map((item) => <ProgressionCard key={item.id} item={item} />)}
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
  );
}
