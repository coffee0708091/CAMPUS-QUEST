import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ImagePlus,
  Link2,
  Smile,
  Tag,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../contexts/AppContext';

const activities = [
  { category: 'STUDY · 학술', title: '대학생 연합 학술제', copy: '전공 발표와 다양한 연구 프로젝트를 한자리에서 만나보세요.', time: '하루', art: '\u{1F393}', tone: 'blue' },
  { category: 'STUDY · 진로', title: '캠퍼스 진로 박람회', copy: '현직자 강연과 직무 상담으로 진로의 방향을 구체화해보세요.', time: '3시간', art: '\u{1F4BC}', tone: 'blue' },
  { category: 'PLAY · CAMPUS', title: '대학교 축제', copy: '공연과 부스, 새로운 사람들로 가득한 캠퍼스를 즐겨보세요.', time: '하루', art: '\u{1F3AA}', tone: 'orange' },
  { category: 'PLAY · LOCAL', title: '지역 문화 축제', copy: '지역의 문화와 먹거리, 공연을 친구들과 함께 경험해보세요.', time: '반나절', art: '\u{1F386}', tone: 'orange' },
];

const studyPresets = [
  { category: 'STUDY · 집중', title: '전공 집중 스터디', copy: '이번 주 전공 목표를 정하고 함께 학습해요.', time: '90분', art: '\u{1F4DA}', tone: 'blue' },
  { category: 'STUDY · 프로젝트', title: '포트폴리오 프로젝트', copy: '작은 결과물 하나를 완성해 경험으로 남겨보세요.', time: '2시간', art: '\u{1F4BB}', tone: 'blue' },
  { category: 'STUDY · 진로', title: '현직자 직무 세미나', copy: '관심 직무의 실제 업무와 필요한 역량을 알아봐요.', time: '60분', art: '\u{1F9D1}\u200D\u{1F4BC}', tone: 'blue' },
  { category: 'STUDY · 기록', title: '학습 회고 아카이브', copy: '이번 주 배운 내용과 성장을 경험카드로 정리해요.', time: '30분', art: '\u{1F4DD}', tone: 'blue' },
];

const playPresets = [
  { category: 'PLAY · 문화', title: '전시와 공연 나들이', copy: '새로운 장면과 이야기를 만나 감각을 환기해보세요.', time: '2시간', art: '\u{1F3A8}', tone: 'orange' },
  { category: 'PLAY · 스포츠', title: '친구들과 야외 스포츠', copy: '함께 움직이며 에너지를 채우는 시간을 가져요.', time: '90분', art: '\u{1F3C0}', tone: 'orange' },
  { category: 'PLAY · 탐험', title: '동네 새로운 곳 탐방', copy: '익숙한 일상 밖의 공간과 사람을 발견해보세요.', time: '2시간', art: '\u{1F5FA}\uFE0F', tone: 'orange' },
  { category: 'PLAY · 회복', title: '느긋한 피크닉', copy: '바쁜 일정을 잠시 내려놓고 충분히 쉬어가세요.', time: '반나절', art: '\u{1F9FA}', tone: 'orange' },
];

export function HomePage() {
  const { state, achievements, addExperience } = useApp();
  const [record, setRecord] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [showcaseIndex, setShowcaseIndex] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [showToBottom, setShowToBottom] = useState(false);
  const unlocked = achievements.filter((item) => item.unlocked);
  const points = state.experiences.reduce((sum, item) => sum + item.points, 0);
  const featured = unlocked[0];
  const ranking = Math.max(1, 20 - unlocked.length);
  const recentAchievement = unlocked[unlocked.length - 1] ?? achievements[0];
  const joinedCrews = state.crews.filter((crew) => crew.joined).sort((a, b) => a.rank - b.rank);
  const recordLength = record.length;
  const studyRatio = state.profile.studyRatio;
  const presetItems = useMemo(() => {
    const studyCount = studyRatio >= 80 ? 4 : studyRatio >= 60 ? 3 : studyRatio >= 40 ? 2 : studyRatio >= 20 ? 1 : 0;
    return [...studyPresets.slice(0, studyCount), ...playPresets.slice(0, 4 - studyCount)];
  }, [studyRatio]);
  const presets = presetItems;

  const today = useMemo(() => new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' }).format(new Date()), []);

  useEffect(() => {
    const updateScrollActions = () => {
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      setShowBackToTop(window.scrollY > 96);
      setShowToBottom(maxScroll > 96 && maxScroll - window.scrollY > 96);
    };
    updateScrollActions();
    window.addEventListener('scroll', updateScrollActions, { passive: true });
    window.addEventListener('resize', updateScrollActions);
    return () => {
      window.removeEventListener('scroll', updateScrollActions);
      window.removeEventListener('resize', updateScrollActions);
    };
  }, []);

  const submitRecord = () => {
    const value = record.trim();
    if (!value) return;
    addExperience({
      title: `${today}의 기록`, category: 'study', date: new Date().toISOString().slice(0, 10),
      summary: value.slice(0, 80), detail: value, points: 10, visibility: 'private', accent: 'blue',
    });
    setRecord('');
    setSubmitted(true);
    window.setTimeout(() => setSubmitted(false), 2200);
  };

  return (
    <div className="home-dashboard">
      <section className="home-page-section home-page-section--record" aria-label="오늘의 기록">
        <h1 className="home-page-title">Home</h1>
        <div className="home-record-column">
          <article className="record-card">
            <h2>오늘의 기록을 남겨보세요.</h2>
            <div className="record-label"><strong>사진 추가</strong><small>사진을 드래그하거나 버튼을 눌러 추가하세요.</small></div>
            <label className="record-dropzone"><ImagePlus size={34} /><input type="file" accept="image/*" aria-label="사진 추가" /></label>
            <div className="record-editor">
              <textarea maxLength={2000} value={record} onChange={(event) => setRecord(event.target.value)} placeholder={'오늘은 어떤 하루였나요?\n자유롭게 작성해보세요.'} />
              <span>{recordLength.toLocaleString()} / 2,000</span>
            </div>
            <div className="record-attachments">
              <div><strong>첨부</strong><span><button aria-label="링크 첨부"><Link2 /></button><button aria-label="태그 추가"><Tag /></button><button aria-label="이모지 추가"><Smile /></button></span></div>
              <button className="file-upload"><Upload size={17} /> 파일 업로드<input type="file" /></button>
            </div>
            <button className="record-submit" disabled={!record.trim()} onClick={submitRecord}>{submitted ? '기록했어요!' : '기록 남기기'}</button>
          </article>
        </div>

        <article className="achievement-showcase">
          <span className="showcase-count">{showcaseIndex + 1} / 3</span>
          <button className="showcase-arrow showcase-arrow--left" onClick={() => setShowcaseIndex((showcaseIndex + 2) % 3)} aria-label="이전 섹션"><ChevronLeft /></button>
          <button className="showcase-arrow showcase-arrow--right" onClick={() => setShowcaseIndex((showcaseIndex + 1) % 3)} aria-label="다음 섹션"><ChevronRight /></button>

          <div className="showcase-slide" key={showcaseIndex}>
            {showcaseIndex === 0 && (
              <>
                <div className="trophy-art"><span>🏆</span></div>
                <div className="showcase-owner"><div className="showcase-avatar">🐰</div><div><small>{featured?.title ?? '꾸준한 탐험가'}</small><strong>{state.profile.nickname}</strong></div></div>
                <div className="showcase-stats"><div><small>현재 점수</small><strong>{points.toLocaleString()}<em> 점</em></strong></div><div><small>개인 랭킹</small><strong>#{ranking}</strong></div></div>
              </>
            )}

            {showcaseIndex === 1 && (
              <div className="recent-achievement-slide">
                <div className="showcase-kicker">최근 획득한 업적</div>
                <div className="recent-achievement-medal">🏅</div>
                <small>{recentAchievement?.category ?? 'ACHIEVEMENT'}</small>
                <h2>{recentAchievement?.title ?? '첫 기록자'}</h2>
                <p>{recentAchievement?.description ?? '새로운 경험을 기록해 첫 업적을 획득했어요.'}</p>
                <div className="recent-achievement-date">최근 활동을 바탕으로 획득한 업적이에요</div>
              </div>
            )}

            {showcaseIndex === 2 && (
              <div className="crew-ranking-slide">
                <div className="showcase-kicker">크루 랭킹</div>
                <div className="crew-ranking-crown">👑</div>
                <div className="crew-ranking-list">
                  {(joinedCrews.length ? joinedCrews : state.crews).slice(0, 3).map((crew) => (
                    <div key={crew.id} className="crew-ranking-item">
                      <strong>#{crew.rank}</strong>
                      <div className="crew-ranking-avatar">CQ</div>
                      <span><b>{crew.name}</b><small>{crew.memberCount}명 · 활동점수 {crew.activityScore}</small></span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="showcase-dots">{[0, 1, 2].map((index) => <button key={index} className={showcaseIndex === index ? 'is-active' : ''} onClick={() => setShowcaseIndex(index)} aria-label={`${index + 1}번 섹션 보기`} />)}</div>
        </article>
      </section>

      <section id="recommendations" className="home-page-section home-page-section--recommendations" aria-label="추천 활동">
        <RecommendationRow title="추천활동" items={activities} />
        <RecommendationRow title="프리셋 추천활동" items={presets} preset />
      </section>
      {(showBackToTop || showToBottom) && (
        <div className="home-scroll-actions" aria-label="페이지 이동">
          {showBackToTop && (
            <button className="home-scroll-action back-to-top" aria-label="맨 위로 이동" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
              <ChevronDown />맨 위로
            </button>
          )}
          {showToBottom && (
            <button
              className="home-scroll-action scroll-to-bottom"
              aria-label="맨 밑으로 이동"
              onClick={() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })}
            >
              <ChevronDown />맨 밑으로
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function RecommendationRow({ title, items, preset = false }: { title: string; items: typeof activities; preset?: boolean }) {
  return (
    <div className={`recommendation-block ${preset ? 'is-preset' : ''}`}>
      <header><h2>{title}</h2><button>모두 보기 <ChevronRight size={16} /></button></header>
      <div className="recommendation-carousel">
        <button className="carousel-arrow" aria-label="이전"><ChevronLeft /></button>
        <div className="recommendation-grid">
          {items.map((item) => (
            <article key={item.title} className={`recommendation-card recommendation-card--${item.tone}`}>
              <div className="recommendation-art"><span>{item.art}</span></div>
              <div className="recommendation-copy"><small>{item.category}</small><h3>{item.title}</h3><p>{item.copy}</p><span><Clock3 size={13} /> {item.time}</span></div>
            </article>
          ))}
        </div>
        <button className="carousel-arrow" aria-label="다음"><ChevronRight /></button>
      </div>
    </div>
  );
}
