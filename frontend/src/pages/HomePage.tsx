import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ImagePlus,
  Upload,
} from 'lucide-react';
import { useMemo, useState, type ChangeEvent } from 'react';
import { useApp } from '../contexts/AppContext';
import {
  useAchievementsQuery,
  useCrewsQuery,
  usePersonalRankingsQuery,
  useUserProgressQuery,
} from '../hooks/useCampusData';
import { achievementCountsBySurface } from '../services/achievementPresentation';
import {
  CampusQuestApiError,
  MAX_EXPERIENCE_FILES,
  createAndOrganizeExperience,
  discardExperienceDraft,
  organizeExperience,
  retryExperienceUploads,
  type ExperienceUploadRetryContext,
} from '../services/api';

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
  const { profile, openCandidate } = useApp();
  const { data: achievements = [] } = useAchievementsQuery();
  const { data: crews = [] } = useCrewsQuery();
  const { data: rankings = [] } = usePersonalRankingsQuery();
  const { data: userProgress = null } = useUserProgressQuery();
  const [record, setRecord] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [error, setError] = useState('');
  const [failedExperienceId, setFailedExperienceId] = useState<string | null>(null);
  const [analysisRetryId, setAnalysisRetryId] = useState<string | null>(null);
  const [uploadRetryContext, setUploadRetryContext] =
    useState<ExperienceUploadRetryContext | null>(null);
  const [showcaseIndex, setShowcaseIndex] = useState(0);
  const unlocked = achievements.filter((item) => item.unlocked);
  const unlockedCount = achievementCountsBySurface(achievements).home;
  const points = userProgress?.total_points ?? 0;
  const featured = unlocked[0];
  const ranking = rankings.find((entry) => entry.isCurrent)?.rank ?? '-';
  const recentAchievement = unlocked[unlocked.length - 1] ?? achievements[0];
  const joinedCrews = crews.filter((crew) => crew.joined).sort((a, b) => a.rank - b.rank);
  const recordLength = record.length;
  const formLocked = submitting || discarding || Boolean(failedExperienceId);
  const studyRatio = profile.studyRatio;
  const presetItems = useMemo(() => {
    const studyCount = studyRatio >= 80 ? 4 : studyRatio >= 60 ? 3 : studyRatio >= 40 ? 2 : studyRatio >= 20 ? 1 : 0;
    return [...studyPresets.slice(0, studyCount), ...playPresets.slice(0, 4 - studyCount)];
  }, [studyRatio]);
  const presets = presetItems;

  const appendFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    const keys = new Set(files.map((file) =>
      `${file.name}:${file.size}:${file.type}:${file.lastModified}`));
    const unique = [...files];
    let duplicateCount = 0;
    for (const file of selected) {
      const key = `${file.name}:${file.size}:${file.type}:${file.lastModified}`;
      if (keys.has(key)) duplicateCount += 1;
      else {
        keys.add(key);
        unique.push(file);
      }
    }
    const overLimit = unique.length > MAX_EXPERIENCE_FILES;
    setFiles(unique.slice(0, MAX_EXPERIENCE_FILES));
    setError([
      duplicateCount ? `중복 파일 ${duplicateCount}개를 제외했습니다.` : '',
      overLimit ? `사진은 최대 ${MAX_EXPERIENCE_FILES}개까지 선택할 수 있습니다.` : '',
    ].filter(Boolean).join(' '));
    event.target.value = '';
  };

  const rememberFailure = (caught: unknown, fallbackExperienceId?: string) => {
    setError(caught instanceof Error ? caught.message : '기록을 분석하지 못했습니다.');
    const apiError = caught instanceof CampusQuestApiError ? caught : null;
    const experienceId = apiError?.experienceId ?? fallbackExperienceId ?? null;
    setFailedExperienceId(experienceId);
    setUploadRetryContext(apiError?.uploadRetryContext ?? null);
    setAnalysisRetryId(apiError?.retryable ? experienceId : null);
  };

  const submitRecord = async () => {
    if (!record.trim() && files.length === 0) return;
    setSubmitting(true);
    setError('');
    setFailedExperienceId(null);
    setAnalysisRetryId(null);
    setUploadRetryContext(null);
    try {
      const result = await createAndOrganizeExperience({ sourceText: record, files });
      setRecord('');
      setFiles([]);
      openCandidate(result);
    } catch (caught) {
      rememberFailure(caught);
    } finally {
      setSubmitting(false);
    }
  };

  const retryUploads = async () => {
    if (!uploadRetryContext) return;
    setSubmitting(true);
    setError('');
    try {
      const result = await retryExperienceUploads(uploadRetryContext);
      setRecord('');
      setFiles([]);
      setFailedExperienceId(null);
      setUploadRetryContext(null);
      openCandidate(result);
    } catch (caught) {
      rememberFailure(caught, uploadRetryContext.experienceId);
    } finally {
      setSubmitting(false);
    }
  };

  const retryAnalysis = async () => {
    if (!analysisRetryId) return;
    setSubmitting(true);
    setError('');
    try {
      const result = await organizeExperience(analysisRetryId);
      setRecord('');
      setFiles([]);
      setFailedExperienceId(null);
      setAnalysisRetryId(null);
      openCandidate(result);
    } catch (caught) {
      rememberFailure(caught, analysisRetryId);
    } finally {
      setSubmitting(false);
    }
  };

  const discardDraft = async () => {
    if (!failedExperienceId) return;
    setDiscarding(true);
    setError('');
    try {
      await discardExperienceDraft(failedExperienceId);
      setFailedExperienceId(null);
      setAnalysisRetryId(null);
      setUploadRetryContext(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '경험 초안을 버리지 못했습니다.');
    } finally {
      setDiscarding(false);
    }
  };

  return (
    <div className="home-page">
      <header className="home-page-intro">
        <h1>Home</h1>
      </header>

      <section className="home-tabs-shell">
        <div className="home-dashboard">
          <section className="home-page-section home-page-section--record" aria-label="오늘의 기록">
            <div className="home-record-column">
          <article className="record-card">
            <h2>오늘의 기록을 남겨보세요.</h2>
            <div className="record-label"><strong>사진 추가</strong><small>사진을 드래그하거나 버튼을 눌러 추가하세요.</small></div>
            <label className="record-dropzone"><ImagePlus size={30} /><span>사진 추가</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={formLocked} onChange={appendFiles} /></label>
            <div className="record-editor">
              <textarea id="home-record-input" maxLength={2000} value={record} disabled={formLocked} onChange={(event) => setRecord(event.target.value)} placeholder={'오늘은 어떤 하루였나요?\n자유롭게 작성해보세요.'} />
              <span>{recordLength.toLocaleString()} / 2,000</span>
            </div>
            {files.length > 0 && (
              <ul className="record-file-list">
                {files.map((file, index) => (
                  <li key={`${file.name}-${file.size}-${index}`}>
                    <span>{file.name}</span>
                    <button type="button" disabled={formLocked} onClick={() => setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}>제거</button>
                  </li>
                ))}
              </ul>
            )}
            <div className="record-attachments">
              <div><strong>첨부</strong><small>JPG, PNG, WEBP · 최대 3개</small></div>
              <label className="file-upload"><Upload size={17} /> 파일 업로드<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={formLocked} onChange={appendFiles} /></label>
            </div>
            {error && <p className="record-error" role="alert">{error}</p>}
            {failedExperienceId && (
              <div className="record-recovery-actions">
                {uploadRetryContext && <button type="button" disabled={submitting || discarding} onClick={() => void retryUploads()}>실패한 파일 {uploadRetryContext.pending.length}개 재업로드</button>}
                {analysisRetryId && <button type="button" disabled={submitting || discarding} onClick={() => void retryAnalysis()}>같은 초안 다시 분석</button>}
                <button type="button" disabled={submitting || discarding} onClick={() => void discardDraft()}>{discarding ? '초안 버리는 중…' : '초안 버리기'}</button>
              </div>
            )}
            <button className="record-submit" disabled={formLocked || (!record.trim() && files.length === 0)} onClick={() => void submitRecord()}>{submitting ? '업로드·분석 중…' : 'AI로 경험 정리하기'}</button>
          </article>
            </div>

            <article className="achievement-showcase">
          <span className="showcase-count">{showcaseIndex + 1} / 3</span>
          <button className="showcase-arrow showcase-arrow--left" onClick={() => setShowcaseIndex((showcaseIndex + 2) % 3)} aria-label="이전 섹션"><ChevronLeft /></button>
          <button className="showcase-arrow showcase-arrow--right" onClick={() => setShowcaseIndex((showcaseIndex + 1) % 3)} aria-label="다음 섹션"><ChevronRight /></button>

          <div className="showcase-slide" key={showcaseIndex}>
            {showcaseIndex === 0 && (
              <>
                <div className="trophy-art"><img src="/images/home-competition.png" alt="경쟁과 성취를 상징하는 트로피" /></div>
                <div className="showcase-owner"><div className="showcase-avatar">🐰</div><div><small>{featured?.title ?? '꾸준한 탐험가'}</small><strong>{profile.nickname}</strong></div></div>
                <div className="showcase-stats"><div><small>현재 점수</small><strong>{points.toLocaleString()}<em> 점</em></strong></div><div><small>개인 랭킹</small><strong>{ranking === '-' ? '-' : `#${ranking}`}</strong></div><div><small>해제 업적</small><strong data-achievement-count="home">{unlockedCount}<em> 개</em></strong></div></div>
              </>
            )}

            {showcaseIndex === 1 && (
              <div className="recent-achievement-slide">
                <div className="showcase-kicker">최근 획득한 업적</div>
                <div className="recent-achievement-medal"><img src="/images/home-balance.png" alt="생활과 진로의 균형" /></div>
                <small>{recentAchievement?.category ?? 'ACHIEVEMENT'}</small>
                <h2>{recentAchievement?.title ?? '첫 기록자'}</h2>
                <p>{recentAchievement?.description ?? '새로운 경험을 기록해 첫 업적을 획득했어요.'}</p>
                <div className="recent-achievement-date">최근 활동을 바탕으로 획득한 업적이에요</div>
              </div>
            )}

            {showcaseIndex === 2 && (
              <div className="crew-ranking-slide">
                <div className="showcase-kicker">크루 랭킹</div>
                <div className="crew-ranking-crown"><img src="/images/home-medal.png" alt="크루 랭킹 메달" /></div>
                <div className="crew-ranking-list">
                  {(joinedCrews.length ? joinedCrews : crews).slice(0, 3).map((crew) => (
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
            <a className="home-scroll-cue" href="#recommendations"><ChevronDown />맨 아래로</a>
          </section>

          <section id="recommendations" className="home-page-section home-page-section--recommendations" aria-label="활동 아이디어 예시">
            <RecommendationRow title="캠퍼스 활동 예시" items={activities} />
            <RecommendationRow title="자가진단 비율별 예시" items={presets} preset />
            <button className="back-to-top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><ChevronDown />맨 위로</button>
          </section>
        </div>
      </section>
    </div>
  );
}

function RecommendationRow({ title, items, preset = false }: { title: string; items: typeof activities; preset?: boolean }) {
  return (
    <div className={`recommendation-block ${preset ? 'is-preset' : ''}`}>
      <header><h2>{title}</h2></header>
      <div className="recommendation-carousel">
        <div className="recommendation-grid">
          {items.map((item) => (
            <article key={item.title} className={`recommendation-card recommendation-card--${item.tone}`}>
              <div className="recommendation-art"><span>{item.art}</span></div>
              <div className="recommendation-copy"><small>{item.category}</small><h3>{item.title}</h3><p>{item.copy}</p><span><Clock3 size={13} /> {item.time}</span></div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
