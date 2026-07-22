import {
  Archive,
  CalendarDays,
  ChevronDown,
  Eye,
  FileText,
  Flame,
  Grid2X2,
  Lightbulb,
  List,
  LockKeyhole,
  Plus,
  Search,
  SearchX,
  Sparkles,
  Tag,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CategoryPill } from '../components/common/CategoryPill';
import { EmptyState } from '../components/common/EmptyState';
import { useApp } from '../contexts/AppContext';
import type { ActivityCategory } from '../types';
import '../styles/archive-figma.css';

const archiveFilters: Array<{ label: string; value: 'all' | ActivityCategory }> = [
  { label: '전체', value: 'all' },
  { label: 'STUDY', value: 'study' },
  { label: 'PLAY', value: 'play' },
  { label: 'CREW', value: 'community' },
  { label: 'PROJECT', value: 'project' },
  { label: 'CAREER', value: 'career' },
];

const categoryLabels: Record<ActivityCategory, string> = {
  study: 'STUDY',
  play: 'PLAY',
  community: 'CREW',
  project: 'PROJECT',
  career: 'CAREER',
};

export function ArchivePage() {
  const { state, searchTerm, setSearchTerm, setExperienceModalOpen, removeExperience } = useApp();
  const [filter, setFilter] = useState<'all' | ActivityCategory>('all');
  const [view, setView] = useState<'grid' | 'list'>('list');
  const [showAll, setShowAll] = useState(false);

  const cards = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return state.experiences.filter((card) => {
      const categoryMatch = filter === 'all' || card.category === filter;
      const searchMatch =
        !query ||
        card.title.toLowerCase().includes(query) ||
        card.summary.toLowerCase().includes(query) ||
        card.detail.toLowerCase().includes(query);
      return categoryMatch && searchMatch;
    });
  }, [filter, searchTerm, state.experiences]);

  const latestDate = state.experiences[0]?.date ?? new Date().toISOString().slice(0, 10);
  const activeMonth = latestDate.slice(0, 7);
  const monthCards = state.experiences.filter((card) => card.date.startsWith(activeMonth));
  const evidenceCount = state.experiences.filter((card) => card.evidenceName).length;
  const publicCount = state.experiences.filter((card) => card.visibility === 'public').length;
  const visibleCards = showAll || filter !== 'all' || Boolean(searchTerm) ? cards : cards.slice(0, 3);
  const categoryCounts = archiveFilters
    .filter((item): item is { label: string; value: ActivityCategory } => item.value !== 'all')
    .map((item) => ({
      ...item,
      count: state.experiences.filter((card) => card.category === item.value).length,
    }))
    .sort((a, b) => b.count - a.count);
  const leadingCategory = categoryCounts[0];
  const monthlyGoal = 8;
  const monthlyProgress = Math.min(100, Math.round((monthCards.length / monthlyGoal) * 100));

  return (
    <main className="figma-archive" aria-label="경험 아카이브">
      <header className="figma-archive__header">
        <div>
          <span className="figma-archive__eyebrow"><Archive size={15} /> ARCHIVE</span>
          <h1>아카이브</h1>
          <p>오늘의 작은 경험부터 오래 기억하고 싶은 순간까지 한곳에 차곡차곡 모아보세요.</p>
        </div>
        <button className="figma-archive__new" type="button" onClick={() => setExperienceModalOpen(true)}>
          <Plus size={18} /> 새 경험 기록
        </button>
      </header>

      <section className="figma-archive__metrics" aria-label="아카이브 요약">
        <article>
          <span className="is-orange"><FileText size={20} /></span>
          <div><small>전체 경험</small><strong>{state.experiences.length}<em>개</em></strong><p>나만의 경험 카드</p></div>
          <Sparkles size={18} aria-hidden="true" />
        </article>
        <article>
          <span className="is-blue"><CalendarDays size={20} /></span>
          <div><small>이번 달 기록</small><strong>{monthCards.length}<em>개</em></strong><p>꾸준히 쌓고 있어요</p></div>
          <TrendingUp size={18} aria-hidden="true" />
        </article>
        <article>
          <span className="is-green"><Eye size={20} /></span>
          <div><small>공개 기록</small><strong>{publicCount}<em>개</em></strong><p>첨부 자료 {evidenceCount}개</p></div>
          <Flame size={18} aria-hidden="true" />
        </article>
      </section>

      <div className="figma-archive__workspace">
        <section className="figma-archive__records" aria-labelledby="archive-recent-title">
          <div className="figma-archive__section-heading">
            <div><span className="figma-archive__eyebrow">MY EXPERIENCE</span><h2 id="archive-recent-title">최근 경험</h2></div>
            <span>{cards.length}개의 기록</span>
          </div>

          <div className="figma-archive__toolbar">
            <label className="figma-archive__search">
              <Search size={15} aria-hidden="true" />
              <span className="sr-only">경험 검색</span>
              <input
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="경험 검색"
              />
            </label>
            <div className="figma-archive__filters" role="group" aria-label="경험 분류">
              {archiveFilters.map((item) => (
                <button
                  type="button"
                  key={item.value}
                  className={filter === item.value ? 'is-active' : ''}
                  aria-pressed={filter === item.value}
                  onClick={() => {
                    setFilter(item.value);
                    setShowAll(item.value !== 'all');
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="figma-archive__view-toggle" role="group" aria-label="보기 방식">
              <button type="button" className={view === 'list' ? 'is-active' : ''} onClick={() => setView('list')} aria-label="목록 보기" aria-pressed={view === 'list'}><List size={17} /></button>
              <button type="button" className={view === 'grid' ? 'is-active' : ''} onClick={() => setView('grid')} aria-label="그리드 보기" aria-pressed={view === 'grid'}><Grid2X2 size={16} /></button>
            </div>
          </div>

          {cards.length === 0 ? (
            <EmptyState
              title="조건에 맞는 경험 카드가 없습니다."
              description="검색어 또는 필터를 바꾸거나 새로운 경험을 기록해보세요."
              actionLabel="경험 카드 만들기"
              onAction={() => setExperienceModalOpen(true)}
            />
          ) : (
            <div className={`figma-archive__card-list is-${view}`}>
              {visibleCards.map((card) => (
                <details key={card.id} className={`figma-archive__card is-${card.category}`}>
                  <summary>
                    <span className="figma-archive__card-visual" aria-hidden="true">
                      {card.category === 'study' && 'B'}
                      {card.category === 'play' && '◉'}
                      {card.category === 'community' && 'C'}
                      {card.category === 'project' && 'M'}
                      {card.category === 'career' && 'P'}
                    </span>
                    <span className="figma-archive__card-copy">
                      <span className="figma-archive__card-meta"><CategoryPill category={card.category} /><time dateTime={card.date}>{card.date.replaceAll('-', '.')}</time></span>
                      <strong>{card.title}</strong>
                      <small>{card.summary}</small>
                    </span>
                    <span className="figma-archive__card-score"><strong>+{card.points}P</strong><small>{card.visibility === 'public' ? <Eye size={13} /> : <LockKeyhole size={13} />}{card.visibility === 'public' ? '공개' : '나만 보기'}</small></span>
                    <ChevronDown className="figma-archive__chevron" size={18} aria-hidden="true" />
                  </summary>
                  <div className="figma-archive__card-detail">
                    <p>{card.detail}</p>
                    <span>{card.evidenceName ? <><FileText size={14} /> {card.evidenceName}</> : '첨부 파일 없음'}</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`“${card.title}” 경험 카드를 삭제할까요?`)) removeExperience(card.id);
                      }}
                      aria-label={`${card.title} 삭제`}
                    >
                      <Trash2 size={15} /> 삭제
                    </button>
                  </div>
                </details>
              ))}
            </div>
          )}

          {searchTerm && cards.length === 0 && <div className="figma-archive__search-note"><SearchX size={16} /> “{searchTerm}” 검색 결과가 없습니다.</div>}

          {filter === 'all' && !searchTerm && cards.length > 3 && (
            <button className="figma-archive__more" type="button" onClick={() => setShowAll((value) => !value)} aria-expanded={showAll}>
              {showAll ? '최근 기록만 보기' : `전체 ${cards.length}개 기록 보기`} <ChevronDown size={16} />
            </button>
          )}
        </section>

        <aside className="figma-archive__sidebar" aria-label="이번 달 아카이브 정보">
          <article className="figma-archive__month-card">
            <div className="figma-archive__month-title"><span><CalendarDays size={18} /></span><div><small>MONTHLY ARCHIVE</small><h2>이번 달 아카이브</h2></div></div>
            <div className="figma-archive__month-number"><strong>{monthCards.length}</strong><span>개의 순간을<br />기록했어요</span></div>
            <div className="figma-archive__goal-title"><span><Target size={15} /> 월간 목표</span><strong>{monthCards.length} / {monthlyGoal}</strong></div>
            <div className="figma-archive__progress" role="progressbar" aria-valuemin={0} aria-valuemax={monthlyGoal} aria-valuenow={Math.min(monthCards.length, monthlyGoal)}><span style={{ width: `${monthlyProgress}%` }} /></div>
            <p>{monthlyProgress >= 100 ? '이번 달 목표를 달성했어요! 멋진 기록이에요.' : `${Math.max(0, monthlyGoal - monthCards.length)}개만 더 기록하면 이번 달 목표를 달성해요.`}</p>
          </article>

          <article className="figma-archive__tag-card">
            <div className="figma-archive__side-heading"><span><Tag size={16} /> 자주 기록한 태그</span><small>전체 기록 기준</small></div>
            <div className="figma-archive__tags">
              {categoryCounts.slice(0, 4).map((item) => <span key={item.value} className={`is-${item.value}`}>#{categoryLabels[item.value]} <strong>{item.count}</strong></span>)}
            </div>
          </article>

          <article className="figma-archive__tip-card">
            <span><Lightbulb size={19} /></span>
            <div><small>TODAY'S TIP</small><h3>한 줄 감정을 더해보세요.</h3><p>무엇을 했는지와 함께 그때의 느낌을 적으면 나중에 더 생생하게 떠올릴 수 있어요.</p></div>
          </article>

          {leadingCategory && (
            <div className="figma-archive__insight"><Sparkles size={15} /><p>가장 많이 쌓인 경험은 <strong>#{leadingCategory.label}</strong>예요.</p></div>
          )}
        </aside>
      </div>
    </main>
  );
}
