import { ArrowRight, BookOpen, CalendarDays, Gamepad2, Plus, Sparkles, Trophy, Users } from 'lucide-react';
import { Button } from '../components/common/Button';
import { ProgressBar } from '../components/common/ProgressBar';
import { useApp } from '../contexts/AppContext';
import { suggestActivities } from '../services/recommendationEngine';

export function HomePage() {
  const { state, achievements, tier, setCurrentPage, setExperienceModalOpen } = useApp();
  const suggestions = suggestActivities(state.experiences);
  const points = state.experiences.reduce((sum, card) => sum + card.points, 0);
  const unlocked = achievements.filter((badge) => badge.unlocked);
  const latestCards = state.experiences.slice(0, 4);

  return (
    <div className="page-stack">
      <section className="home-hero">
        <div>
          <span className="eyebrow"><Sparkles size={15} /> {state.profile.nickname}님의 오늘</span>
          <h2>기록이 쌓일수록<br />나의 방향이 선명해집니다.</h2>
          <p>지금 한 일을 짧게 남기고, 업적과 다음 행동으로 연결해보세요.</p>
          <div className="home-hero__actions">
            <Button icon={<Plus size={17} />} onClick={() => setExperienceModalOpen(true)}>오늘 경험 기록</Button>
            <Button variant="secondary" onClick={() => setCurrentPage('guide')}>가이드 보기</Button>
          </div>
        </div>
        <div className="home-hero__balance">
          <div className="balance-donut" style={{ '--study-ratio': `${state.profile.studyRatio * 3.6}deg` } as React.CSSProperties}>
            <div>
              <strong>{state.profile.studyRatio}%</strong>
              <span>STUDY</span>
            </div>
          </div>
          <div className="balance-legend">
            <span><BookOpen size={16} /> STUDY <strong>{state.profile.studyRatio}%</strong></span>
            <span><Gamepad2 size={16} /> PLAY <strong>{100 - state.profile.studyRatio}%</strong></span>
          </div>
        </div>
      </section>

      <section className="home-stat-grid">
        <article>
          <span><Trophy size={18} /></span>
          <div><small>열린 업적</small><strong>{unlocked.length}</strong></div>
        </article>
        <article>
          <span><Sparkles size={18} /></span>
          <div><small>경험 점수</small><strong>{points}P</strong></div>
        </article>
        <article>
          <span><Users size={18} /></span>
          <div><small>참여 크루</small><strong>{state.crews.filter((crew) => crew.joined).length}</strong></div>
        </article>
        <article>
          <span><CalendarDays size={18} /></span>
          <div><small>진행 목표</small><strong>{state.goals.length}</strong></div>
        </article>
      </section>

      <section className="home-grid">
        <article className="home-panel home-panel--tier">
          <div className="section-title-row">
            <div><span className="eyebrow">현재 티어</span><h3>{tier.name} Lv.{tier.level}</h3></div>
            <button onClick={() => setCurrentPage('achievements')}>업적 보기 ›</button>
          </div>
          <div className="home-tier-row">
            <div className="tier-emblem tier-emblem--small"><div className="tier-emblem__shield">{tier.level}</div></div>
            <div>
              <p>다음 티어까지 꾸준히 경험을 쌓아보세요.</p>
              <ProgressBar value={points - tier.min} max={tier.max - tier.min} tone="blue" />
              <span>{points - tier.min} / {tier.max - tier.min}P</span>
            </div>
          </div>
        </article>

        <article className="home-panel">
          <div className="section-title-row">
            <div><span className="eyebrow">AI 추천</span><h3>이번 주 작은 도전</h3></div>
            <button onClick={() => setCurrentPage('guide')}>전체 보기 ›</button>
          </div>
          <div className="quick-suggestion-list">
            {suggestions.map((item) => (
              <button key={item.title} onClick={() => setCurrentPage('guide')}>
                <span className={`category-dot category-dot--${item.category}`} />
                <div><strong>{item.title}</strong><small>{item.effort}</small></div>
                <ArrowRight size={16} />
              </button>
            ))}
          </div>
        </article>
      </section>

      <section className="content-section">
        <div className="section-heading section-heading--with-action">
          <div><h2>최근 경험</h2><span>{state.experiences.length}개</span></div>
          <button className="text-action" onClick={() => setCurrentPage('archive')}>아카이브 전체 보기 <ArrowRight size={16} /></button>
        </div>
        <div className="recent-experience-grid">
          {latestCards.map((card) => (
            <article key={card.id} className={`recent-card recent-card--${card.accent}`}>
              <span className={`category-pill category-pill--${card.category}`}>{card.category.toUpperCase()}</span>
              <h3>{card.title}</h3>
              <p>{card.summary}</p>
              <footer><span>{card.date.replaceAll('-', '.')}</span><strong>+{card.points}P</strong></footer>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
