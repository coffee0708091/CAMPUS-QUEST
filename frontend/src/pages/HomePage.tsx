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
import { useMemo, useState } from 'react';
import { useApp } from '../contexts/AppContext';

const activities = [
  { category: '집중 학습', title: '도서로 깊이 공부', copy: '짧은 시간이라도 몰입의 힘을 길러요.', time: '25분', art: '📖', tone: 'blue' },
  { category: '언어 학습', title: '영어 듣기 훈련', copy: '짧은 뉴스로 실력을 키워보세요.', time: '20분', art: '🎧', tone: 'blue' },
  { category: '활동 · 습관', title: '감사 일기 쓰기', copy: '오늘의 고마웠던 순간을 기록해보세요.', time: '10분', art: '🪴', tone: 'orange' },
  { category: '휴식 & 회복', title: '스트레칭 루틴', copy: '가볍게 몸을 풀고 에너지를 충전해요.', time: '15분', art: '🧘', tone: 'orange' },
];

const presets = [
  { category: '집중 모드', title: '깊게 집중하기', copy: '방해 없이 몰입할 수 있는 환경', time: '50분', art: '📚', tone: 'blue' },
  { category: '성장 모드', title: '꾸준히 성장하기', copy: '작은 목표를 쌓아 큰 변화를', time: '40분', art: '🌳', tone: 'green' },
  { category: '밸런스 모드', title: '학습과 휴식 균형', copy: '공부와 휴식의 조화를 찾아요', time: '60분', art: '🌇', tone: 'orange' },
  { category: '회복 모드', title: '마음 재충전하기', copy: '편안한 시간으로 나를 돌봐요', time: '30분', art: '🛋️', tone: 'orange' },
];

export function HomePage() {
  const { state, achievements, addExperience } = useApp();
  const [record, setRecord] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const unlocked = achievements.filter((item) => item.unlocked);
  const points = state.experiences.reduce((sum, item) => sum + item.points, 0);
  const featured = unlocked[0];
  const ranking = Math.max(1, 20 - unlocked.length);
  const recordLength = record.length;

  const today = useMemo(() => new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' }).format(new Date()), []);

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
        <div className="home-record-column">
          <h1 className="home-section-title">기록</h1>
          <article className="record-card">
            <h2>오늘의 기록을 남겨보세요.</h2>
            <div className="record-editor">
              <textarea maxLength={2000} value={record} onChange={(event) => setRecord(event.target.value)} placeholder={'오늘은 어떤 하루였나요?\n자유롭게 작성해보세요.'} />
              <span>{recordLength.toLocaleString()} / 2,000</span>
            </div>
            <div className="record-label"><strong>사진 추가</strong><small>사진을 드래그하거나 버튼을 눌러 추가하세요.</small></div>
            <label className="record-dropzone"><ImagePlus size={30} /><span>사진 추가</span><input type="file" accept="image/*" /></label>
            <div className="record-attachments">
              <div><strong>첨부</strong><span><button aria-label="링크 첨부"><Link2 /></button><button aria-label="태그 추가"><Tag /></button><button aria-label="이모지 추가"><Smile /></button></span></div>
              <button className="file-upload"><Upload size={17} /> 파일 업로드<input type="file" /></button>
            </div>
            <button className="record-submit" disabled={!record.trim()} onClick={submitRecord}>{submitted ? '기록했어요!' : '기록 남기기'}</button>
          </article>
        </div>

        <article className="achievement-showcase">
          <span className="showcase-count">1 / {Math.max(1, unlocked.length)}</span>
          <button className="showcase-arrow showcase-arrow--left" aria-label="이전 업적"><ChevronLeft /></button>
          <div className="trophy-art"><span>🏆</span></div>
          <button className="showcase-arrow showcase-arrow--right" aria-label="다음 업적"><ChevronRight /></button>
          <div className="showcase-owner"><div className="showcase-avatar">🐰</div><div><small>꾸준한 탐험가</small><strong>{featured?.title ?? 'MOMO'}</strong></div></div>
          <div className="showcase-stats"><div><small>현재 점수</small><strong>{points.toLocaleString()}<em> 점</em></strong></div><div><small>현재 랭킹</small><strong>#{ranking}</strong></div></div>
          <div className="showcase-dots"><i /><i /><i /></div>
        </article>
        <a className="home-scroll-cue" href="#recommendations"><ChevronDown /> 스크롤 다운</a>
      </section>

      <section id="recommendations" className="home-page-section home-page-section--recommendations" aria-label="추천 활동">
        <RecommendationRow title="추천활동" items={activities} />
        <RecommendationRow title="프리셋 추천활동" items={presets} preset />
        <button className="back-to-top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><ChevronDown />맨 위로</button>
      </section>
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
