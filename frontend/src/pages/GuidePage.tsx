import {
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  Code2,
  Gamepad2,
  Settings,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useApp } from '../contexts/AppContext';
import { useExperiencesQuery } from '../hooks/useCampusData';
import type { ActivityCategory, ExperienceCard } from '../types';
import '../styles/pathway-past-reference.css';
import '../styles/pathway.css';

type PathwayTab = 'past' | 'future';

const TAB_LABELS: Record<PathwayTab, string> = {
  past: '과거',
  future: '미래',
};

const categoryIcons = {
  study: BookOpen,
  play: Gamepad2,
  community: Users,
  project: Code2,
  career: BriefcaseBusiness,
};

const skillGrowth: Record<ActivityCategory, Array<[string, number]>> = {
  study: [['전공 지식', 10], ['분석력', 8], ['자기주도', 6]],
  play: [['창의성', 10], ['행동력', 8], ['관찰력', 7]],
  community: [['협업', 10], ['커뮤니케이션', 9], ['리더십', 6]],
  project: [['문제 해결', 10], ['프로젝트 수행', 9], ['협업', 7]],
  career: [['직무 이해', 10], ['진로 설계', 9], ['커뮤니케이션', 7]],
};

const careerKeywords = ['직무 전문성', '문제 해결', '커뮤니케이션', '협업', '프로젝트 실행', '포트폴리오'];

const radarSkills = [
  { label: '직무 전문성', target: 85, weights: { study: .8, play: .1, community: .2, project: .5, career: .7 } },
  { label: '문제 해결', target: 82, weights: { study: .6, play: .2, community: .3, project: .9, career: .4 } },
  { label: '커뮤니케이션', target: 76, weights: { study: .1, play: .4, community: .9, project: .4, career: .6 } },
  { label: '협업', target: 78, weights: { study: .2, play: .4, community: 1, project: .7, career: .3 } },
  { label: '프로젝트 실행', target: 88, weights: { study: .3, play: .2, community: .4, project: 1, career: .4 } },
  { label: '포트폴리오', target: 80, weights: { study: .3, play: .2, community: .2, project: .8, career: .7 } },
];

const actionMap = [
  '전공 심화 스터디를 진행하고 학습 결과를 정리하기',
  '실제 불편을 해결하는 소규모 프로젝트 진행하기',
  '발표나 현직자 인터뷰를 아카이브 경험으로 남기기',
  '다양한 역할을 나누는 CREW 프로젝트에 참여하기',
  '방학 중 결과물이 남는 개인 프로젝트 완성하기',
  '기존 경험 카드의 증빙과 결과물을 포트폴리오로 재구성하기',
];

const careerSignals = ['기획', '운영', '협업', '팀', '리더', '발표', '프로젝트', '제작', '연구', '공모전', '대회', '축제', '봉사', '멘토', '인턴', '직무'];

function radarPoint(value: number, index: number, radius = 102) {
  const angle = -Math.PI / 2 + index * Math.PI / 3;
  const distance = radius * value / 100;
  return `${180 + Math.cos(angle) * distance},${142 + Math.sin(angle) * distance}`;
}

function scoreSkills(cards: ExperienceCard[]) {
  return radarSkills.map((skill) => Math.min(
    100,
    Math.round(cards.reduce(
      (sum, card) => sum + card.points * skill.weights[card.category] * (card.evidenceName ? 1.12 : 1),
      0,
    ) * .42),
  ));
}

function isCareerRelevant(card: ExperienceCard) {
  if (card.category !== 'play') return true;
  const text = `${card.title} ${card.summary} ${card.detail}`;
  return careerSignals.some((signal) => text.includes(signal));
}

function readTabFromUrl(): PathwayTab {
  return new URLSearchParams(window.location.search).get('tab') === 'future' ? 'future' : 'past';
}

function updateTabInUrl(tab: PathwayTab) {
  const url = new URL(window.location.href);
  url.searchParams.set('tab', tab);
  window.history.pushState({ ...window.history.state, pathwayTab: tab }, '', url);
}

function PastPathway() {
  const { profile, setCurrentPage } = useApp();
  const { data: experiences = [] } = useExperiencesQuery();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [experienceFilter, setExperienceFilter] = useState<'all' | 'study' | 'play' | 'crew'>('all');
  const milestones = useMemo(
    () => experiences
      .filter(isCareerRelevant)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-8),
    [experiences],
  );
  const filterGroup = (category: ActivityCategory) => category === 'community' || category === 'project' ? 'crew' : category;
  const active = selectedId ? milestones.find((item) => item.id === selectedId) : undefined;
  const career = profile.careerInterest || '아직 진로를 설정하지 않았어요';
  const radarScores = scoreSkills(experiences);
  const currentPoints = radarScores.map((value, index) => radarPoint(value, index)).join(' ');
  const targetPoints = radarSkills.map((skill, index) => radarPoint(skill.target, index)).join(' ');
  const selectedScores = active ? scoreSkills([active]) : [0, 0, 0, 0, 0, 0];
  const strongest = active ? radarSkills[selectedScores.indexOf(Math.max(...selectedScores))]?.label : undefined;

  return (
    <main className="pathways-career-page pathway-inner-panel" role="tabpanel" id="pathway-panel-past" aria-labelledby="pathway-tab-past">
      <header className="pathways-career-head">
        <span>PAST</span>
        <h1>나의 대학생활 타임라인</h1>
        <p>저장된 경험을 분류별로 살펴보는 기록 기반 자가진단입니다.</p>
      </header>

      <section className="pathways-career-top">
        <div className="pathways-career-timeline">
          <div className="pathways-year-row"><span>2023 · 1학년</span><span>2024 · 2학년</span><span>2025 · 3학년</span></div>
          <div className="pathways-career-track">
            <i />
            <div className='pathways-filter-buttons' role='group' aria-label='경험 유형 필터'>
              {(['all', 'study', 'play', 'crew'] as const).map((filter) => <button type='button' key={filter} className={experienceFilter === filter ? 'is-active' : ''} onClick={() => { setExperienceFilter((current) => filter !== 'all' && current === filter ? 'all' : filter); setSelectedId(null); }}>{filter.toUpperCase()}</button>)}
            </div>
            {milestones.map((item) => {
              const Icon = categoryIcons[item.category];
              return (
                <button type="button" key={item.id} className={`${active?.id === item.id ? 'is-active' : ''} ${experienceFilter !== 'all' && filterGroup(item.category) !== experienceFilter ? 'is-filtered-out' : ''} ${experienceFilter !== 'all' && filterGroup(item.category) === experienceFilter ? 'is-category-highlighted' : ''} is-${filterGroup(item.category)}`} onClick={() => setSelectedId(item.id)}>
                  <span className={`is-${item.category}`}><Icon size={17} /></span>
                  <strong>{item.title}</strong>
                  <small>{item.date.replaceAll('-', '.')} · {item.category.toUpperCase()}</small>
                  <p>{item.summary}</p>
                </button>
              );
            })}
          </div>
        </div>

        <aside className="pathways-career-goal">
          <span><BriefcaseBusiness size={17} />나의 진로</span>
          <h2>{career}</h2>
          <p>설정한 진로를 자가진단의 참고 기준으로 표시합니다.</p>
          <section className="pathways-career-keywords">
            <strong>공통 역량 예시</strong>
            <div>{careerKeywords.slice(0, 4).map((keyword) => <span key={keyword}>#{keyword}</span>)}</div>
          </section>
          <button type="button" onClick={() => setCurrentPage('settings')}><Settings size={14} />진로 변경</button>
        </aside>
      </section>

      <section className="pathways-career-bottom">
        <article className="pathways-experience-panel">
          {active ? (
            <>
              <header><div><span>선택한 경험</span><small>{active.category.toUpperCase()} · {active.date.replaceAll('-', '.')}</small></div><strong>+{active.points}P</strong></header>
              <div className="pathways-experience-card">
                <div className={`pathways-experience-visual is-${active.category}`}><span>{active.title.slice(0, 2)}</span></div>
                <div><h2>{active.title}</h2><p>{active.summary}</p><small>{active.visibility.toUpperCase()}</small></div>
              </div>
              <section className="pathways-career-insight"><h3>내 기록과 설정한 목표</h3><p>{active.detail}</p><ArrowRight size={16} /><strong>{career}</strong></section>
              <section className="pathways-skill-growth"><h3>분류별 환산 예시</h3><div>{skillGrowth[active.category].map(([label, value]) => <span key={label}><b>{label}</b><strong>+{value}</strong></span>)}</div></section>
            </>
          ) : <p>타임라인에서 활동을 선택해주세요.</p>}
        </article>

        <aside className="pathways-radar-panel">
          <header><div><h2>기록 점수 환산 자가진단</h2><p>{career}</p></div></header>
          <div className="pathways-radar-chart">
            <svg viewBox="0 0 360 300" role="img" aria-label="기록 점수 환산 참고 차트">
              {[20, 40, 60, 80, 100].map((level) => <polygon key={level} points={radarSkills.map((_, index) => radarPoint(level, index)).join(' ')} className="radar-grid" />)}
              {radarSkills.map((skill, index) => {
                const [x, y] = radarPoint(100, index).split(',');
                const [textX, textY] = radarPoint(122, index).split(',');
                return <g key={skill.label}><line x1="180" y1="142" x2={x} y2={y} className="radar-axis" /><text x={textX} y={textY} textAnchor="middle" dominantBaseline="middle">{skill.label}</text></g>;
              })}
              <polygon points={targetPoints} className="radar-target" />
              <polygon points={currentPoints} className="radar-current" />
              {radarScores.map((value, index) => {
                const [x, y] = radarPoint(value, index).split(',');
                return <circle key={radarSkills[index].label} cx={x} cy={y} r="3.5" className="radar-dot" />;
              })}
            </svg>
          </div>
          <div className="pathways-radar-legend"><span><i className="is-current" />기록 기반 환산치</span><span><i className="is-target" />참고 목표선</span></div>
          <footer><span>선택한 경험의 분류별 참고치</span><strong>{strongest ?? '-'} +{Math.max(...selectedScores)}</strong></footer>
        </aside>
      </section>
    </main>
  );
}

function FuturePathway() {
  const { profile, setCurrentPage, setExperienceModalOpen } = useApp();
  const { data: experiences = [] } = useExperiencesQuery();
  const career = profile.careerInterest || '목표 진로 미설정';
  const scores = scoreSkills(experiences);
  const futureCurrentPoints = scores.map((value, index) => radarPoint(value, index)).join(' ');
  const futureTargetPoints = radarSkills.map((skill, index) => radarPoint(skill.target, index)).join(' ');
  const gaps = radarSkills
    .map((skill, index) => ({ ...skill, current: scores[index], gap: Math.max(0, skill.target - scores[index]), action: actionMap[index] }))
    .sort((a, b) => b.gap - a.gap);
  const fit = Math.round(scores.reduce(
    (sum, value, index) => sum + Math.min(value, radarSkills[index].target) / radarSkills[index].target,
    0,
  ) / radarSkills.length * 100);

  return (
    <main className="pathways-future-page pathway-inner-panel" role="tabpanel" id="pathway-panel-future" aria-labelledby="pathway-tab-future">
      <header className="pathways-future-head"><h1>기록 기반 자가진단 예시</h1><p>저장된 경험의 분류와 점수를 단순 환산한 참고 화면이며 전문 진로 진단이 아닙니다.</p></header>
      <section className="pathways-future-summary">
        <div><span>현재 목표</span><strong>{career}</strong><section className="pathways-future-career-keywords"><small>필수 역량</small><div>{careerKeywords.slice(0, 5).map((keyword) => <em key={keyword}>#{keyword}</em>)}</div></section><button type="button" onClick={() => setCurrentPage('settings')}>목표 변경</button></div>
        <div className="pathways-future-radar-summary">
          <header><span>기록 점수 환산</span><strong>{fit}% <small>참고치</small></strong></header>
          <svg viewBox="0 0 360 285" role="img" aria-label="기록 점수 환산치와 참고 목표선 비교">
            {[25, 50, 75, 100].map((level) => <polygon key={level} points={radarSkills.map((_, index) => radarPoint(level, index)).join(' ')} className="radar-grid" />)}
            {radarSkills.map((skill, index) => { const [x, y] = radarPoint(100, index).split(','); const [tx, ty] = radarPoint(120, index).split(','); return <g key={skill.label}><line x1="180" y1="142" x2={x} y2={y} className="radar-axis" /><text x={tx} y={ty} textAnchor="middle" dominantBaseline="middle">{skill.label}</text></g>; })}
            <polygon points={futureTargetPoints} className="radar-target" />
            <polygon points={futureCurrentPoints} className="radar-current" />
          </svg>
          <footer><span><i className="is-current" />기록 기반 환산치</span><span><i className="is-target" />참고 목표선</span></footer>
        </div>
        <div><span>참고 목표선과 차이</span><strong>{gaps.filter((item) => item.gap > 0).slice(0, 4).length}개 항목 확인</strong></div>
      </section>
      <section className="pathways-future-grid">
        <article className="pathways-gap-panel">
          <header><h2>환산치가 낮은 항목</h2><span>자가진단</span></header>
          <div>{gaps.slice(0, 5).map((item, index) => <section key={item.label}><b>{index + 1}</b><div><strong>{item.label}</strong><span>현재 {item.current} · 목표 {item.target}</span><div><i style={{ width: `${item.current}%` }} /></div></div><em>-{item.gap}</em></section>)}</div>
        </article>
        <article className="pathways-action-panel">
          <header><h2>활동 아이디어 예시</h2><span>정적 예시</span></header>
          <div>{gaps.slice(0, 4).map((item, index) => <section key={item.label}><span>{String(index + 1).padStart(2, '0')}</span><div><small>{item.label} 참고</small><strong>{item.action}</strong><p>완료한 활동은 새 경험 카드로 직접 기록할 수 있습니다.</p></div></section>)}</div>
          <button type="button" onClick={() => setExperienceModalOpen(true)}>새 경험 기록하기</button>
        </article>
      </section>
    </main>
  );
}

export function GuidePage() {
  const [activeTab, setActiveTab] = useState<PathwayTab>(readTabFromUrl);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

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
    let nextIndex: number;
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
        <div className="pathway-page__title">
          <div><h1>Pathways</h1><p>경험 기록을 정리하는 자가진단 참고 화면</p></div>
        </div>
      </header>

      <div className="pathway-tabs-shell">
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
        {activeTab === 'past' ? <PastPathway /> : <FuturePathway />}
      </div>
    </div>
  );
}
