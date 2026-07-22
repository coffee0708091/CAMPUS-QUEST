import {
  ArrowRight,
  BookOpenCheck,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ChevronRight,
  CircleAlert,
  Compass,
  Flag,
  GraduationCap,
  Plus,
  Sparkles,
  Target,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '../components/common/Button';
import { CreateGoalModal } from '../components/guide/CreateGoalModal';
import { GoalPlanner } from '../components/guide/GoalPlanner';
import { useApp } from '../contexts/AppContext';
import { suggestActivities } from '../services/recommendationEngine';
import type { ActivityCategory, ExperienceCard } from '../types';
import '../styles/pathway.css';

type PathwayTab = 'past' | 'future';

const TAB_LABELS: Record<PathwayTab, string> = {
  past: '과거',
  future: '미래',
};

const CATEGORY_LABELS: Record<ActivityCategory, string> = {
  study: '학업',
  play: '활동',
  community: '커뮤니티',
  project: '프로젝트',
  career: '진로',
};

const CATEGORY_ICONS = {
  study: GraduationCap,
  play: Sparkles,
  community: Users,
  project: BookOpenCheck,
  career: BriefcaseBusiness,
};

const FUTURE_SKILLS = [
  { label: '전공 전문성', value: 72, tone: 'blue' },
  { label: '프로젝트 실행력', value: 64, tone: 'purple' },
  { label: '협업 및 커뮤니케이션', value: 51, tone: 'orange' },
  { label: '문제 해결력', value: 45, tone: 'green' },
] as const;

function readTabFromUrl(): PathwayTab {
  const value = new URLSearchParams(window.location.search).get('tab');
  return value === 'past' ? 'past' : 'future';
}

function updateTabInUrl(tab: PathwayTab) {
  const url = new URL(window.location.href);
  url.searchParams.set('tab', tab);
  window.history.pushState({ ...window.history.state, pathwayTab: tab }, '', url);
}

function formatExperienceDate(date: string) {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(parsed);
}

function PastPathway({ experiences }: { experiences: ExperienceCard[] }) {
  const [category, setCategory] = useState<'all' | ActivityCategory>('all');
  const [period, setPeriod] = useState<'all' | 'year'>('all');

  const filtered = useMemo(() => {
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

    return [...experiences]
      .filter((item) => category === 'all' || item.category === category)
      .filter((item) => period === 'all' || new Date(item.date) >= oneYearAgo)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [category, experiences, period]);

  const timeline = filtered.slice(0, 5);
  const archive = filtered.slice(0, 3);
  const studyCount = experiences.filter((item) => item.category === 'study').length;
  const peopleCount = experiences.filter((item) => item.category === 'community').length;
  const actionCount = experiences.filter((item) =>
    ['play', 'project', 'career'].includes(item.category),
  ).length;

  return (
    <div className="pathway-panel pathway-panel--past" role="tabpanel" id="pathway-panel-past" aria-labelledby="pathway-tab-past">
      <header className="pathway-panel__heading">
        <div>
          <span className="pathway-kicker">MY CAMPUS JOURNEY</span>
          <h2>지나온 대학생활을 한눈에 돌아보세요</h2>
          <p>기록한 경험이 쌓여 나만의 성장 경로가 됩니다.</p>
        </div>
        <div className="pathway-filters" aria-label="과거 경험 필터">
          <label>
            <span>기간</span>
            <select value={period} onChange={(event) => setPeriod(event.target.value as 'all' | 'year')}>
              <option value="all">전체 기간</option>
              <option value="year">최근 1년</option>
            </select>
          </label>
          <label>
            <span>분류</span>
            <select value={category} onChange={(event) => setCategory(event.target.value as 'all' | ActivityCategory)}>
              <option value="all">모든 경험</option>
              {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <section className="pathway-surface pathway-timeline-section">
        <div className="pathway-section-heading">
          <div>
            <span>01</span>
            <h3>대학생활 타임라인</h3>
          </div>
          <small>{filtered.length}개의 경험</small>
        </div>
        {timeline.length > 0 ? (
          <ol className="pathway-timeline">
            {timeline.map((experience, index) => {
              const Icon = CATEGORY_ICONS[experience.category];
              return (
                <li key={experience.id}>
                  <div className={`pathway-timeline__marker pathway-tone--${experience.category}`}><Icon size={18} /></div>
                  <article>
                    <div className="pathway-timeline__meta">
                      <span>{CATEGORY_LABELS[experience.category]}</span>
                      <time dateTime={experience.date}>{formatExperienceDate(experience.date)}</time>
                    </div>
                    <h4>{experience.title}</h4>
                    <p>{experience.summary}</p>
                    <small>+{experience.points} CQ</small>
                  </article>
                  {index < timeline.length - 1 && <span className="pathway-timeline__line" aria-hidden="true" />}
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="pathway-empty">
            <CalendarDays size={24} />
            <strong>조건에 맞는 경험이 없습니다.</strong>
            <span>필터를 변경해 다른 기록을 확인해 보세요.</span>
          </div>
        )}
      </section>

      <section className="pathway-surface pathway-archive-section">
        <div className="pathway-section-heading">
          <div>
            <span>02</span>
            <h3>경험 아카이브</h3>
          </div>
          <small>기억하고 싶은 순간</small>
        </div>
        <div className="pathway-archive-grid">
          {archive.map((experience) => {
            const Icon = CATEGORY_ICONS[experience.category];
            return (
              <article key={experience.id} className={`pathway-archive-card pathway-archive-card--${experience.category}`}>
                <div className="pathway-archive-card__top">
                  <span><Icon size={17} /> {CATEGORY_LABELS[experience.category]}</span>
                  <ChevronRight size={17} />
                </div>
                <h4>{experience.title}</h4>
                <p>{experience.summary}</p>
                <time dateTime={experience.date}>{formatExperienceDate(experience.date)}</time>
              </article>
            );
          })}
        </div>
      </section>

      <section className="pathway-surface pathway-intelligence">
        <div className="pathway-section-heading">
          <div>
            <span>03</span>
            <h3>나의 경험 지능 영역</h3>
          </div>
          <small>균형 있게 확장되는 역량</small>
        </div>
        <div className="pathway-intelligence__content">
          <div className="pathway-venn" aria-label="탐구, 관계, 실행 경험의 교집합">
            <span className="pathway-venn__study">탐구<strong>{studyCount}</strong></span>
            <span className="pathway-venn__people">관계<strong>{peopleCount}</strong></span>
            <span className="pathway-venn__action">실행<strong>{actionCount}</strong></span>
            <b>CQ</b>
          </div>
          <div className="pathway-intelligence__summary">
            <span className="pathway-kicker">EXPERIENCE INSIGHT</span>
            <h4>실행 경험을 중심으로 나만의 강점이 만들어지고 있어요.</h4>
            <p>서로 다른 영역의 경험을 연결할수록 문제를 바라보는 관점과 Campus Quest 지수가 함께 성장합니다.</p>
            <ul>
              <li><Check size={15} /> 가장 많이 쌓인 영역: 실행</li>
              <li><Check size={15} /> 다음 추천 영역: 관계와 협업</li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}

function FuturePathway({ onCreateGoal }: { onCreateGoal: () => void }) {
  const { state, setExperienceModalOpen } = useApp();
  const suggestions = suggestActivities(state.experiences);
  const primaryGoal = state.goals[0];
  const overallProgress = primaryGoal?.progress ?? 58;

  return (
    <div className="pathway-panel pathway-panel--future" role="tabpanel" id="pathway-panel-future" aria-labelledby="pathway-tab-future">
      <section className="pathway-goal-summary">
        <div className="pathway-goal-summary__intro">
          <span className="pathway-kicker">CURRENT DESTINATION</span>
          <h2>{primaryGoal?.title ?? '나만의 진로 목표를 설정해 보세요'}</h2>
          <p>현재 경험을 분석해 목표에 필요한 다음 단계를 정리했어요.</p>
          <Button icon={<Plus size={17} />} onClick={onCreateGoal}>새 목표 설정</Button>
        </div>
        <div className="pathway-goal-summary__score" aria-label={`목표 달성도 ${overallProgress}%`}>
          <div className="pathway-progress-ring" style={{ '--pathway-progress': `${overallProgress * 3.6}deg` } as React.CSSProperties}>
            <span><strong>{overallProgress}%</strong>목표 달성도</span>
          </div>
          <div>
            <strong>4개</strong>
            <span>핵심 역량</span>
          </div>
        </div>
      </section>

      <section className="pathway-future-grid">
        <div className="pathway-surface pathway-skill-card">
          <div className="pathway-section-heading">
            <div><span>01</span><h3>목표에 필요한 역량</h3></div>
            <small>현재 경험 기반</small>
          </div>
          <div className="pathway-skill-list">
            {FUTURE_SKILLS.map((skill) => (
              <div className="pathway-skill" key={skill.label}>
                <div><strong>{skill.label}</strong><span>{skill.value}%</span></div>
                <div className="pathway-skill__track"><span className={`pathway-skill__fill pathway-skill__fill--${skill.tone}`} style={{ width: `${skill.value}%` }} /></div>
              </div>
            ))}
          </div>
          <div className="pathway-skill-card__tip">
            <CircleAlert size={18} />
            <p><strong>협업 경험을 보완해 보세요.</strong><span>팀 안에서 역할을 맡고 결과를 회고한 기록이 필요해요.</span></p>
          </div>
        </div>

        <div className="pathway-surface pathway-activity-card">
          <div className="pathway-section-heading">
            <div><span>02</span><h3>부족한 경험을 채울 활동</h3></div>
            <small>AI 추천</small>
          </div>
          <div className="pathway-activity-list">
            {suggestions.slice(0, 3).map((item, index) => (
              <article key={item.title}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <div><strong>{item.title}</strong><p>{item.reason}</p></div>
                <ArrowRight size={17} />
              </article>
            ))}
          </div>
          <button className="pathway-outline-action" onClick={() => setExperienceModalOpen(true)}>
            경험 카드 추가하기 <ChevronRight size={16} />
          </button>
        </div>
      </section>

      <section className="pathway-goals">
        <div className="pathway-section-heading pathway-section-heading--large">
          <div><span><Flag size={16} /></span><h3>진행 중인 목표</h3></div>
          <small>{state.goals.length}개</small>
        </div>
        {state.goals.length > 0 ? (
          <div className="goal-list">{state.goals.map((goal) => <GoalPlanner key={goal.id} goal={goal} />)}</div>
        ) : (
          <button className="pathway-empty pathway-empty--button" onClick={onCreateGoal}>
            <Target size={25} /><strong>아직 진행 중인 목표가 없습니다.</strong><span>첫 목표를 만들고 추천 경로를 확인해 보세요.</span>
          </button>
        )}
      </section>
    </div>
  );
}

export function GuidePage() {
  const [activeTab, setActiveTab] = useState<PathwayTab>(readTabFromUrl);
  const [isGoalOpen, setGoalOpen] = useState(false);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const { state } = useApp();

  useEffect(() => {
    const handlePopState = () => setActiveTab(readTabFromUrl());
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const selectTab = (tab: PathwayTab) => {
    if (tab === activeTab) return;
    updateTabInUrl(tab);
    setActiveTab(tab);
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const tabs: PathwayTab[] = ['past', 'future'];
    let nextIndex = index;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    else return;

    event.preventDefault();
    selectTab(tabs[nextIndex]);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div className="pathway-page">
      <header className="pathway-page__header">
        <div>
          <span className="pathway-page__icon"><Compass size={22} /></span>
          <div><span>PATHWAY</span><h1>나의 경험에서 다음 가능성으로</h1></div>
        </div>
        <div className="pathway-tabs" role="tablist" aria-label="Pathway 기간 선택">
          {(['past', 'future'] as PathwayTab[]).map((tab, index) => (
            <button
              key={tab}
              ref={(node) => { tabRefs.current[index] = node; }}
              id={`pathway-tab-${tab}`}
              role="tab"
              type="button"
              aria-selected={activeTab === tab}
              aria-controls={`pathway-panel-${tab}`}
              tabIndex={activeTab === tab ? 0 : -1}
              className={activeTab === tab ? 'is-active' : ''}
              onClick={() => selectTab(tab)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              {TAB_LABELS[tab]}
            </button>
          ))}
        </div>
      </header>

      {activeTab === 'past' ? (
        <PastPathway experiences={state.experiences} />
      ) : (
        <FuturePathway onCreateGoal={() => setGoalOpen(true)} />
      )}

      <CreateGoalModal open={isGoalOpen} onClose={() => setGoalOpen(false)} />
    </div>
  );
}
