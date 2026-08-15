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
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { useExperiencesQuery } from '../hooks/useCampusData';
import type { ActivityCategory } from '../types';
import '../styles/achievement-rank.css';
import '../styles/achievement-tier.css';

type Filter = 'all' | ActivityCategory | 'balance';
type SortId = 'recent' | 'progress' | 'name';

const FILTERS: Array<{ label: string; value: Filter }> = [
  { label: 'ALL', value: 'all' },
  { label: 'STUDY', value: 'study' },
  { label: 'PLAY', value: 'play' },
  { label: 'CREW', value: 'community' },
  { label: 'PROJECT', value: 'project' },
  { label: 'CAREER', value: 'career' },
  { label: 'BALANCE', value: 'balance' },
];

const GRADE_NAMES = ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'DIAMOND'] as const;
const GRADE_STEPS = [1, 2, 3, 5, 8];

function gradeIndex(value: number) {
  let result = -1;
  GRADE_STEPS.forEach((step, index) => {
    if (value >= step) result = index;
  });
  return result;
}

export function AchievementsPage() {
  const { searchTerm, setSearchTerm, setCurrentPage } = useApp();
  const { data: cards = [] } = useExperiencesQuery();
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<SortId>('recent');
  const total = cards.reduce((sum, card) => sum + card.points, 0);
  const count = (category: ActivityCategory) => cards.filter((card) => card.category === category).length;
  const evidence = cards.filter((card) => card.evidenceName).length;
  const publicCount = cards.filter((card) => card.visibility === 'public').length;

  const badges = useMemo(() => [
    { id: 'first', title: 'FIRST RECORD', desc: '첫 경험을 아카이브에 남겼어요.', category: 'balance' as Filter, now: Math.min(cards.length, 1), goal: 1, Icon: Star },
    { id: 'study', title: 'STUDY MASTER', desc: '배움의 과정을 꾸준히 기록했어요.', category: 'study' as Filter, now: count('study'), goal: 3, Icon: BookOpen },
    { id: 'play', title: 'PLAY EXPLORER', desc: '새로운 일상과 경험을 발견했어요.', category: 'play' as Filter, now: count('play'), goal: 3, Icon: Gamepad2 },
    { id: 'crew', title: 'CREW CONNECTOR', desc: '사람들과 함께 성장했어요.', category: 'community' as Filter, now: count('community'), goal: 2, Icon: Users },
    { id: 'project', title: 'PROJECT MAKER', desc: '아이디어를 실제 결과물로 만들었어요.', category: 'project' as Filter, now: count('project'), goal: 2, Icon: Sparkles },
    { id: 'career', title: 'CAREER FINDER', desc: '나만의 커리어 방향을 탐색했어요.', category: 'career' as Filter, now: count('career'), goal: 2, Icon: BriefcaseBusiness },
    { id: 'proof', title: 'EVIDENCE KEEPER', desc: '사진과 파일로 경험을 증명했어요.', category: 'balance' as Filter, now: evidence, goal: 5, Icon: FileCheck2 },
    { id: 'share', title: 'OPEN SHARER', desc: '다른 사람에게 경험을 공유했어요.', category: 'balance' as Filter, now: publicCount, goal: 8, Icon: Share2 },
    { id: 'balance', title: 'BALANCE ARCHITECT', desc: 'STUDY와 PLAY의 균형을 만들었어요.', category: 'balance' as Filter, now: Math.min(count('study'), 3) + Math.min(count('play'), 3), goal: 6, Icon: Crown },
    { id: 'points', title: 'POINT COLLECTOR', desc: '기록으로 300P를 모았어요.', category: 'balance' as Filter, now: total, goal: 300, Icon: Award },
  ], [cards, evidence, publicCount, total]);

  const units = (badge: (typeof badges)[number]) => badge.id === 'points' ? Math.floor(badge.now / 50) : badge.now;
  const ranked = useMemo(
    () => badges
      .map((badge) => ({ ...badge, grade: gradeIndex(units(badge)) }))
      .sort((a, b) => b.grade - a.grade || units(b) - units(a)),
    [badges],
  );
  const representative = ranked.find((badge) => badge.grade >= 0) ?? ranked[0];
  const representativeGrade = representative.grade >= 0 ? GRADE_NAMES[representative.grade] : 'LOCKED';
  const representativeArchive = cards.find(
    (card) => representative.category === 'balance' || card.category === representative.category,
  ) ?? cards[0];
  const isMaxGrade = representative.grade === GRADE_NAMES.length - 1;
  const representativeUnits = units(representative);
  const nextStep = isMaxGrade
    ? representativeUnits
    : GRADE_STEPS[Math.max(0, representative.grade + 1)];

  const shown = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase('ko-KR');
    return ranked
      .filter((badge) => filter === 'all' || badge.category === filter)
      .filter((badge) => !query || `${badge.title} ${badge.desc}`.toLocaleLowerCase('ko-KR').includes(query))
      .sort((a, b) => {
        if (sort === 'name') return a.title.localeCompare(b.title);
        if (sort === 'progress') return (b.now / b.goal) - (a.now / a.goal);
        return b.grade - a.grade || units(b) - units(a);
      });
  }, [filter, ranked, searchTerm, sort]);

  const earned = ranked.filter((badge) => badge.grade >= 0).length;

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
              <option value="recent">등급순</option>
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
            <div className={`achievement-gold achievement-gold--${representativeGrade.toLowerCase()}`}>
              <span>REPRESENTATIVE · {representativeGrade}</span>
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
              <span>{isMaxGrade ? 'MAXIMUM TIER' : '다음 업그레이드까지'}</span>
              <strong>{representativeGrade}</strong>
              <div>
                <i style={{ width: `${isMaxGrade ? 100 : Math.min(100, representativeUnits / nextStep * 100)}%` }} />
              </div>
              <small>
                {isMaxGrade ? 'DIAMOND COMPLETED' : `${representativeUnits} / ${nextStep}`} · {total} EXPERIENCE POINT
              </small>
            </div>
          </section>

          <section className="achievement-badge-section">
            <header>
              <h2>업적 배지 컬렉션</h2>
              <span>{earned} EARNED · {shown.length} BADGES</span>
            </header>

            {shown.length > 0 ? (
              <div className="achievement-badge-scroll">
                {shown.map((badge) => {
                  const unlocked = badge.grade >= 0;
                  const grade = unlocked ? GRADE_NAMES[badge.grade] : 'LOCKED';
                  const next = GRADE_STEPS[Math.min(badge.grade + 1, GRADE_STEPS.length - 1)];
                  return (
                    <article
                      key={badge.id}
                      className={`achievement-badge achievement-badge--${badge.category} achievement-badge--grade-${grade.toLowerCase()} ${unlocked ? 'is-earned' : 'is-locked'}`}
                    >
                      <div className="achievement-badge-icon">
                        {unlocked ? <badge.Icon size={27} /> : <LockKeyhole size={23} />}
                      </div>
                      <div>
                        <small>{grade}</small>
                        <h3>{badge.title}</h3>
                        <p>{badge.desc}</p>
                        <span>{units(badge)} / {next}</span>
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
