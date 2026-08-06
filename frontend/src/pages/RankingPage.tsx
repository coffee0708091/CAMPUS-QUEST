import { ArrowRight, Award, ChevronDown, Crown, Flame, Sparkles, TrendingUp, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../contexts/AppContext';
import '../styles/home-ranking.css';

type RankingMode = 'personal' | 'crew';

interface RankingEntry {
  id: string;
  name: string;
  detail: string;
  score: number;
  achievements: number;
  streak: number;
  isCurrent?: boolean;
}

const studentNames = ['박서준', '이하늘', '최유진', '정다은', '강민호', '윤서아', '한지우', '오현우', '송예린', '임도윤', '문채린', '조하람', '김태오', '배수아'];
const crewNames = ['Campus Makers', '오늘도 한 걸음', 'Sejong Explorers', 'Pixel Pioneers', '러닝 메이트', 'Code & Coffee', '기록의 발견', 'Dream Builders', '청춘 연구소', '함께 걷는 길', 'Project Nova', 'Open Campus'];

function Podium({ entries, mode }: { entries: RankingEntry[]; mode: RankingMode }) {
  const order = [entries[1], entries[0], entries[2]].filter(Boolean);

  return (
    <div className="cq-ranking__podium" aria-label={`${mode === 'personal' ? '개인' : '크루'} 상위 3위`}>
      {order.map((entry, index) => {
        const rank = index === 0 ? 2 : index === 1 ? 1 : 3;
        return (
          <article key={entry.id} className={`cq-ranking__podium-card is-rank-${rank}`}>
            {rank === 1 && <Crown className="cq-ranking__crown" size={25} aria-hidden="true" />}
            <span className="cq-ranking__avatar" aria-hidden="true">{entry.name.slice(0, 1)}</span>
            <span className="cq-ranking__medal">{rank}</span>
            <h3>{entry.name}</h3>
            <p>{entry.detail}</p>
            <strong>{entry.score.toLocaleString()} P</strong>
          </article>
        );
      })}
    </div>
  );
}

export function RankingPage() {
  const { state, achievements, setCurrentPage } = useApp();
  const [mode, setMode] = useState<RankingMode>('personal');
  const [period, setPeriod] = useState('이번 학기');
  const myPoints = state.experiences.reduce((sum, experience) => sum + experience.points, 0);
  const myAchievements = achievements.filter((achievement) => achievement.unlocked).length;

  const personalRanking = useMemo<RankingEntry[]>(() => {
    const generated = studentNames.map((name, index) => ({
      id: `student-${index}`,
      name,
      detail: `${['컴퓨터공학과', '디자인학과', '경영학과', '전자정보통신공학과'][index % 4]} ${2 + (index % 3)}학년`,
      score: Math.max(120, 1380 - index * 73),
      achievements: Math.max(3, 24 - index),
      streak: Math.max(1, 18 - index),
    }));
    const mine: RankingEntry = {
      id: 'current-user',
      name: state.profile.nickname,
      detail: `${state.profile.major || '전공 미설정'} · ${state.profile.grade}`,
      score: myPoints,
      achievements: myAchievements,
      streak: Math.max(1, Math.min(14, state.experiences.length)),
      isCurrent: true,
    };
    return [...generated, mine].sort((a, b) => b.score - a.score).slice(0, 15);
  }, [myAchievements, myPoints, state.experiences.length, state.profile]);

  const crewRanking = useMemo<RankingEntry[]>(() => {
    const stateEntries = state.crews.map((crew) => ({
      id: crew.id,
      name: crew.name,
      detail: `${crew.memberCount}명 · ${crew.tags.slice(0, 2).join(' / ')}`,
      score: crew.activityScore * 12,
      achievements: Math.max(3, Math.round(crew.activityScore / 5)),
      streak: Math.max(1, 16 - crew.rank),
      isCurrent: crew.joined,
    }));
    const generated = crewNames.map((name, index) => ({
      id: `crew-rank-${index}`,
      name,
      detail: `${4 + (index % 5)}명 · 캠퍼스 활동 크루`,
      score: 1420 - index * 77,
      achievements: 25 - index,
      streak: Math.max(2, 20 - index),
    }));
    return [...stateEntries, ...generated].sort((a, b) => b.score - a.score).slice(0, 15);
  }, [state.crews]);

  const ranking = mode === 'personal' ? personalRanking : crewRanking;
  const myRank = ranking.findIndex((entry) => entry.isCurrent) + 1;

  return (
    <main className="cq-ranking" aria-label="Campus Quest 랭킹">
      <header className="cq-ranking-page-intro">
        <div className="cq-ranking-page-intro__copy">
          <h1>Achievements</h1>
          <p>나의 대학생활이 트로피와 배지로 쌓인 공간</p>
        </div>
      </header>
      <div className="cq-ranking-tabs-shell">
        <nav className="cq-ranking__primary-tabs" aria-label="업적 메뉴">
          <button type="button" onClick={() => setCurrentPage('achievements')}>업적 보관소</button>
          <button type="button" className="is-active" aria-current="page">랭킹</button>
        </nav>

        <section className="cq-ranking__viewport cq-ranking__overview" aria-labelledby="ranking-title">
        <header className="cq-ranking__header" style={{ float: 'right' }}>
          <label className="cq-ranking__period">
            <span className="sr-only">집계 기간</span>
            <select value={period} onChange={(event) => setPeriod(event.target.value)}>
              <option>이번 학기</option>
              <option>이번 달</option>
              <option>전체 기간</option>
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </label>
        </header>

        <div className="cq-ranking__mode-tabs" role="tablist" aria-label="랭킹 구분">
          <button type="button" role="tab" aria-selected={mode === 'personal'} className={mode === 'personal' ? 'is-active' : ''} onClick={() => setMode('personal')}><Award size={17} /> 개인 랭킹</button>
          <button type="button" role="tab" aria-selected={mode === 'crew'} className={mode === 'crew' ? 'is-active' : ''} onClick={() => setMode('crew')}><Users size={17} /> 크루 랭킹</button>
        </div>

        <Podium entries={ranking} mode={mode} />

        <aside className="cq-ranking__my-rank" aria-label="나의 현재 순위">
          <span className="cq-ranking__my-icon"><Sparkles size={20} /></span>
          <div>
            <small>{mode === 'personal' ? '나의 현재 순위' : '가입 크루 중 최고 순위'}</small>
            <strong>{myRank > 0 ? `${myRank}위` : '순위 집계 중'}</strong>
          </div>
          <div><small>활동 점수</small><strong>{myPoints.toLocaleString()} P</strong></div>
          <div><small>해제 업적</small><strong>{myAchievements}개</strong></div>
          <p><TrendingUp size={16} /> 다음 순위까지 꾸준히 경험을 기록해보세요.</p>
        </aside>
        </section>

        <section className="cq-ranking__viewport cq-ranking__details" aria-labelledby="ranking-table-title">
        <div className="cq-section-heading cq-section-heading--page">
          <div><span className="cq-kicker">FULL RANKING</span><h2 id="ranking-table-title">{mode === 'personal' ? '개인' : '크루'} 전체 랭킹</h2><p>{period} 활동 점수와 성장 지표를 비교해보세요.</p></div>
          <span className="cq-ranking__updated">최근 업데이트 · 오늘</span>
        </div>

        <div className="cq-ranking__content-grid">
          <div className="cq-ranking__table-wrap" tabIndex={0} aria-label="가로로 스크롤 가능한 랭킹 표">
            <table>
              <caption className="sr-only">{mode === 'personal' ? '개인' : '크루'} 1위부터 15위까지 상세 순위</caption>
              <thead><tr><th scope="col">순위</th><th scope="col">이름</th><th scope="col">활동 점수</th><th scope="col">업적</th><th scope="col">연속 기록</th><th scope="col">변동</th></tr></thead>
              <tbody>
                {ranking.map((entry, index) => (
                  <tr key={entry.id} className={entry.isCurrent ? 'is-current' : ''}>
                    <td><span className={`cq-ranking__rank is-${index + 1}`}>{index + 1}</span></td>
                    <th scope="row"><span className="cq-ranking__table-avatar" aria-hidden="true">{entry.name.slice(0, 1)}</span><span>{entry.name}<small>{entry.detail}</small></span>{entry.isCurrent && <em>MY</em>}</th>
                    <td><strong>{entry.score.toLocaleString()}</strong> P</td>
                    <td>{entry.achievements}개</td>
                    <td><Flame size={14} /> {entry.streak}일</td>
                    <td><span className={index % 4 === 3 ? 'is-down' : 'is-up'}>{index % 4 === 3 ? '−1' : index % 3 === 0 ? '+2' : '−'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <aside className="cq-ranking__tips">
            <span className="cq-ranking__tips-icon"><TrendingUp size={23} /></span>
            <span className="cq-kicker">GROWTH TIPS</span>
            <h3>한 단계 더 올라가려면?</h3>
            <p>점수만 높이는 것보다 다양한 경험을 꾸준히 기록하는 게 중요해요.</p>
            <ul>
              <li><span>01</span><div><strong>오늘의 경험 기록</strong><small>짧은 기록도 매일 남겨보세요.</small></div></li>
              <li><span>02</span><div><strong>Study와 Play 균형</strong><small>서로 다른 분야의 업적을 열어보세요.</small></div></li>
              <li><span>03</span><div><strong>크루 활동 참여</strong><small>함께하는 프로젝트에서 보너스를 얻어요.</small></div></li>
            </ul>
            <button type="button" onClick={() => setCurrentPage('guide')}>추천 활동 확인하기 <ArrowRight size={16} /></button>
          </aside>
        </div>
        </section>
      </div>
    </main>
  );
}
