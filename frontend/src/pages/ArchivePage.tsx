import {
  Eye,
  FileText,
  Grid2X2,
  List,
  LockKeyhole,
  Plus,
  SearchX,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CategoryPill } from '../components/common/CategoryPill';
import { EmptyState } from '../components/common/EmptyState';
import { useApp } from '../contexts/AppContext';
import type { ActivityCategory } from '../types';

const archiveFilters: Array<{ label: string; value: 'all' | ActivityCategory }> = [
  { label: '전체', value: 'all' },
  { label: 'STUDY', value: 'study' },
  { label: 'PLAY', value: 'play' },
  { label: 'CREW', value: 'community' },
  { label: 'PROJECT', value: 'project' },
  { label: 'CAREER', value: 'career' },
];

export function ArchivePage() {
  const {
    state,
    searchTerm,
    setExperienceModalOpen,
    candidate,
    dataLoading,
    dataError,
    refreshServerData,
  } = useApp();
  const [filter, setFilter] = useState<'all' | ActivityCategory>('all');
  const [view, setView] = useState<'grid' | 'list'>('grid');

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

  return (
    <div className="page-stack">
      <section className="archive-toolbar">
        <div className="filter-tabs filter-tabs--plain">
          {archiveFilters.map((item) => (
            <button
              key={item.value}
              className={filter === item.value ? 'is-active' : ''}
              onClick={() => setFilter(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="view-toggle">
          <button
            className={view === 'grid' ? 'is-active' : ''}
            onClick={() => setView('grid')}
            aria-label="그리드 보기"
          >
            <Grid2X2 size={17} />
          </button>
          <button
            className={view === 'list' ? 'is-active' : ''}
            onClick={() => setView('list')}
            aria-label="목록 보기"
          >
            <List size={18} />
          </button>
        </div>
      </section>

      <section className="archive-summary-banner">
        <div>
          <span>나의 기록</span>
          <strong>{state.experiences.length}</strong>
          <small>개의 경험 카드</small>
        </div>
        <p>
          사소해 보이는 활동도 기록하면 나의 관심, 성장 과정, 협업 경험을 보여주는 근거가 됩니다.
        </p>
        <button onClick={() => setExperienceModalOpen(true)}>
          <Plus size={17} /> 새 경험 기록
        </button>
      </section>

      {candidate && (
        <section className="candidate-resume-banner">
          <div>
            <strong>확정하지 않은 AI 후보가 있습니다.</strong>
            <span>{candidate.title}</span>
          </div>
          <button onClick={() => setExperienceModalOpen(true)}>검토 이어서 하기</button>
        </section>
      )}

      {dataError && (
        <section className="data-error-banner" role="alert">
          <span>{dataError}</span>
          <button onClick={() => void refreshServerData()}>다시 불러오기</button>
        </section>
      )}

      {dataLoading && <p className="data-loading" role="status">확정된 경험을 불러오는 중입니다.</p>}

      {!dataLoading && cards.length === 0 ? (
        <EmptyState
          title="조건에 맞는 경험 카드가 없습니다."
          description="검색어 또는 필터를 바꾸거나 새로운 경험을 기록해보세요."
          actionLabel="경험 카드 만들기"
          onAction={() => setExperienceModalOpen(true)}
        />
      ) : (
        <div className={`experience-list experience-list--${view}`}>
          {cards.map((card) => (
            <article key={card.id} className={`experience-card experience-card--${card.accent}`}>
              <div className="experience-card__visual">
                <span className="experience-card__glyph">
                  {card.category === 'study' && 'B'}
                  {card.category === 'play' && '◉'}
                  {card.category === 'community' && 'C'}
                  {card.category === 'project' && 'M'}
                  {card.category === 'career' && 'P'}
                </span>
              </div>
              <div className="experience-card__body">
                <div className="experience-card__meta">
                  <CategoryPill category={card.category} />
                  <span>{card.date.replaceAll('-', '.')}</span>
                </div>
                <h3>{card.title}</h3>
                <p>{card.summary}</p>
                <div className="experience-card__evidence">
                  {card.evidenceName ? (
                    <span><FileText size={14} /> {card.evidenceName}</span>
                  ) : (
                    <span>첨부 파일 없음</span>
                  )}
                </div>
                <footer>
                  <span className="visibility-label">
                    {card.visibility === 'public' ? <Eye size={14} /> : <LockKeyhole size={14} />}
                    {card.visibility === 'public' ? '공개' : '나만 보기'}
                  </span>
                  <strong>+{card.points}P</strong>
                </footer>
              </div>
            </article>
          ))}
        </div>
      )}

      {searchTerm && cards.length === 0 && (
        <div className="search-note"><SearchX size={16} /> “{searchTerm}” 검색 결과가 없습니다.</div>
      )}
    </div>
  );
}
