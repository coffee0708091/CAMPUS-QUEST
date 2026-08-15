import { ArrowRight, Award, Crown, Sparkles, TrendingUp, Users } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../contexts/AppContext';
import {
  useAchievementsQuery,
  useCrewRankingsQuery,
  usePersonalRankingsQuery,
  useUserProgressQuery,
} from '../hooks/useCampusData';
import { achievementCountsBySurface } from '../services/achievementPresentation';
import type { CrewRankingEntry, PersonalRankingEntry } from '../types';
import '../styles/home-ranking.css';

type RankingMode = 'personal' | 'crew';

function PersonalPodium({ entries }: { entries: PersonalRankingEntry[] }) {
  const order = [
    entries.find((entry) => entry.rank === 2),
    entries.find((entry) => entry.rank === 1),
    entries.find((entry) => entry.rank === 3),
  ].filter((entry): entry is PersonalRankingEntry => Boolean(entry));

  return (
    <div className="cq-ranking__podium" aria-label="개인 상위 3위">
      {order.map((entry) => (
        <article key={entry.id} className={`cq-ranking__podium-card is-rank-${entry.rank}`}>
          {entry.rank === 1 && <Crown className="cq-ranking__crown" size={25} aria-hidden="true" />}
          <span className="cq-ranking__avatar" aria-hidden="true">{entry.name.slice(0, 1)}</span>
          <span className="cq-ranking__medal">{entry.rank}</span>
          <h3>{entry.name}</h3>
          <p>{entry.detail}</p>
          <strong>{entry.score.toLocaleString()} P</strong>
        </article>
      ))}
    </div>
  );
}

function CrewPodium({ entries }: { entries: CrewRankingEntry[] }) {
  const order = [
    entries.find((entry) => entry.rank === 2),
    entries.find((entry) => entry.rank === 1),
    entries.find((entry) => entry.rank === 3),
  ].filter((entry): entry is CrewRankingEntry => Boolean(entry));

  return (
    <div className="cq-ranking__podium" aria-label="크루 상위 3위">
      {order.map((entry) => (
        <article key={entry.id} className={`cq-ranking__podium-card is-rank-${entry.rank}`}>
          {entry.rank === 1 && <Crown className="cq-ranking__crown" size={25} aria-hidden="true" />}
          <span className="cq-ranking__avatar" aria-hidden="true">{entry.name.slice(0, 1)}</span>
          <span className="cq-ranking__medal">{entry.rank}</span>
          <h3>{entry.name}</h3>
          <p>{entry.memberCount}명 · 완료 경험 {entry.completedExperiences}개</p>
          <strong>{entry.score.toLocaleString()} P</strong>
        </article>
      ))}
    </div>
  );
}

function PersonalRankingTable({ entries }: { entries: PersonalRankingEntry[] }) {
  return (
    <table data-ranking-kind="personal">
      <caption className="sr-only">개인 상세 순위</caption>
      <thead><tr><th scope="col">순위</th><th scope="col">이름</th><th scope="col">활동 점수</th><th scope="col">업적</th><th scope="col">기록</th><th scope="col">집계</th></tr></thead>
      <tbody>
        {entries.map((entry) => (
          <tr key={entry.id} className={entry.isCurrent ? 'is-current' : ''}>
            <td><span className={`cq-ranking__rank is-${entry.rank}`}>{entry.rank}</span></td>
            <th scope="row"><span className="cq-ranking__table-avatar" aria-hidden="true">{entry.name.slice(0, 1)}</span><span>{entry.name}<small>{entry.detail}</small></span>{entry.isCurrent && <em>MY</em>}</th>
            <td><strong>{entry.score.toLocaleString()}</strong> P</td>
            <td>{entry.achievements}개</td>
            <td>{entry.records}개</td>
            <td><span>현재</span></td>
          </tr>
        ))}
        {entries.length === 0 && <tr><td colSpan={6}>공개된 개인 랭킹 데이터가 없습니다.</td></tr>}
      </tbody>
    </table>
  );
}

function CrewRankingTable({ entries }: { entries: CrewRankingEntry[] }) {
  return (
    <table data-ranking-kind="crew">
      <caption className="sr-only">크루 상세 순위</caption>
      <thead><tr><th scope="col">순위</th><th scope="col">크루</th><th scope="col">크루 점수</th><th scope="col">구성원</th><th scope="col">완료 경험</th><th scope="col">참여</th></tr></thead>
      <tbody>
        {entries.map((entry) => (
          <tr key={entry.id} className={entry.isJoined ? 'is-current' : ''}>
            <td><span className={`cq-ranking__rank is-${entry.rank}`}>{entry.rank}</span></td>
            <th scope="row"><span className="cq-ranking__table-avatar" aria-hidden="true">{entry.name.slice(0, 1)}</span><span>{entry.name}<small>서버 집계 크루 지표</small></span>{entry.isJoined && <em>JOINED</em>}</th>
            <td><strong>{entry.score.toLocaleString()}</strong> P</td>
            <td>{entry.memberCount}명</td>
            <td>{entry.completedExperiences}개</td>
            <td><span>{entry.isJoined ? '참여 중' : '-'}</span></td>
          </tr>
        ))}
        {entries.length === 0 && <tr><td colSpan={6}>공개된 크루 랭킹 데이터가 없습니다.</td></tr>}
      </tbody>
    </table>
  );
}

export function RankingPage() {
  const { setCurrentPage } = useApp();
  const { data: achievements = [] } = useAchievementsQuery();
  const { data: personalRankings = [] } = usePersonalRankingsQuery();
  const { data: crewRankings = [] } = useCrewRankingsQuery();
  const { data: userProgress = null } = useUserProgressQuery();
  const [mode, setMode] = useState<RankingMode>('personal');
  const currentPersonal = personalRankings.find((entry) => entry.isCurrent);
  const bestJoinedCrew = crewRankings
    .filter((entry) => entry.isJoined)
    .sort((left, right) => left.rank - right.rank)[0];
  const myAchievements = achievementCountsBySurface(achievements).ranking;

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
            <span className="cq-ranking__period">전체 기간</span>
          </header>

          <div className="cq-ranking__mode-tabs" role="tablist" aria-label="랭킹 구분">
            <button type="button" role="tab" aria-selected={mode === 'personal'} className={mode === 'personal' ? 'is-active' : ''} onClick={() => setMode('personal')}><Award size={17} /> 개인 랭킹</button>
            <button type="button" role="tab" aria-selected={mode === 'crew'} className={mode === 'crew' ? 'is-active' : ''} onClick={() => setMode('crew')}><Users size={17} /> 크루 랭킹</button>
          </div>

          {mode === 'personal'
            ? <PersonalPodium entries={personalRankings} />
            : <CrewPodium entries={crewRankings} />}

          {mode === 'personal' ? (
            <aside className="cq-ranking__my-rank" aria-label="나의 현재 순위">
              <span className="cq-ranking__my-icon"><Sparkles size={20} /></span>
              <div><small>나의 현재 순위</small><strong>{currentPersonal ? `${currentPersonal.rank}위` : '순위 집계 중'}</strong></div>
              <div><small>활동 점수</small><strong>{(userProgress?.total_points ?? 0).toLocaleString()} P</strong></div>
              <div><small>해제 업적</small><strong data-achievement-count="ranking">{myAchievements}개</strong></div>
              <p><TrendingUp size={16} /> 다음 순위까지 꾸준히 경험을 기록해보세요.</p>
            </aside>
          ) : (
            <aside className="cq-ranking__my-rank" aria-label="가입 크루 랭킹 요약">
              <span className="cq-ranking__my-icon"><Users size={20} /></span>
              <div><small>가입 크루 중 최고 순위</small><strong>{bestJoinedCrew ? `${bestJoinedCrew.rank}위` : '가입 크루 없음'}</strong></div>
              <div><small>크루 점수</small><strong>{bestJoinedCrew ? `${bestJoinedCrew.score.toLocaleString()} P` : '-'}</strong></div>
              <div><small>완료 경험</small><strong>{bestJoinedCrew ? `${bestJoinedCrew.completedExperiences}개` : '-'}</strong></div>
              <p><Users size={16} /> {bestJoinedCrew ? `구성원 ${bestJoinedCrew.memberCount}명의 서버 집계입니다.` : '크루에 참여하면 집계 지표를 볼 수 있어요.'}</p>
            </aside>
          )}
        </section>

        <section className="cq-ranking__viewport cq-ranking__details" aria-labelledby="ranking-table-title">
          <div className="cq-section-heading cq-section-heading--page">
            <div><span className="cq-kicker">FULL RANKING</span><h2 id="ranking-table-title">{mode === 'personal' ? '개인' : '크루'} 전체 랭킹</h2><p>{mode === 'personal' ? '개인의 활동 점수와 성장 기록을 확인해보세요.' : '크루 점수, 구성원 수, 완료 경험을 서버 집계로 확인해보세요.'}</p></div>
            <span className="cq-ranking__updated">최근 업데이트 · 오늘</span>
          </div>

          <div className="cq-ranking__content-grid">
            <div className="cq-ranking__table-wrap" tabIndex={0} aria-label="가로로 스크롤 가능한 랭킹 표">
              {mode === 'personal'
                ? <PersonalRankingTable entries={personalRankings} />
                : <CrewRankingTable entries={crewRankings} />}
            </div>

            <aside className="cq-ranking__tips">
              <span className="cq-ranking__tips-icon"><TrendingUp size={23} /></span>
              <span className="cq-kicker">GROWTH TIPS</span>
              <h3>한 단계 더 올라가려면?</h3>
              <p>점수만 높이는 것보다 다양한 경험을 꾸준히 기록하는 게 중요해요.</p>
              <ul>
                <li><span>01</span><div><strong>오늘의 경험 기록</strong><small>짧은 기록도 매일 남겨보세요.</small></div></li>
                <li><span>02</span><div><strong>Study와 Play 균형</strong><small>서로 다른 분야의 업적을 열어보세요.</small></div></li>
                <li><span>03</span><div><strong>크루 활동 참여</strong><small>함께하는 프로젝트 경험을 기록해보세요.</small></div></li>
              </ul>
              <button type="button" onClick={() => setCurrentPage('guide')}>활동 가이드 확인하기 <ArrowRight size={16} /></button>
            </aside>
          </div>
        </section>
      </div>
    </main>
  );
}
