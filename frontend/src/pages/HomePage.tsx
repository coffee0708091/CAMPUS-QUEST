import {
  ChevronDown,
  Clock3,
  ImagePlus,
  Upload,
} from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { useApp } from '../contexts/AppContext';
import {
  CampusQuestApiError,
  MAX_EXPERIENCE_FILES,
  createAndOrganizeExperience,
  discardExperienceDraft,
  organizeExperience,
  retryExperienceUploads,
} from '../services/api';
import type { ExperienceUploadRetryContext } from '../services/api';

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
  const { achievements, openCandidate, userProgress } = useApp();
  const [record, setRecord] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [error, setError] = useState('');
  const [failedExperienceId, setFailedExperienceId] = useState<string | null>(null);
  const [analysisRetryId, setAnalysisRetryId] = useState<string | null>(null);
  const [uploadRetryContext, setUploadRetryContext] = useState<ExperienceUploadRetryContext | null>(null);
  const unlocked = achievements.filter((item) => item.unlocked);
  const points = userProgress?.total_points ?? 0;
  const featured = unlocked[0];
  const ranking = Math.max(1, 20 - unlocked.length);
  const recordLength = record.length;
  const formLocked = submitting || discarding || Boolean(failedExperienceId);

  const appendFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    const keys = new Set(files.map((file) => `${file.name}:${file.size}:${file.type}:${file.lastModified}`));
    const unique = [...files];
    let duplicateCount = 0;
    for (const file of selected) {
      const key = `${file.name}:${file.size}:${file.type}:${file.lastModified}`;
      if (keys.has(key)) {
        duplicateCount += 1;
      } else {
        keys.add(key);
        unique.push(file);
      }
    }
    const overLimit = unique.length > MAX_EXPERIENCE_FILES;
    setFiles(unique.slice(0, MAX_EXPERIENCE_FILES));
    setError([
      duplicateCount > 0 ? `중복 파일 ${duplicateCount}개를 제외했습니다.` : '',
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
      const result = await createAndOrganizeExperience({
        sourceText: record,
        files,
      });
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
    <div className="home-dashboard">
      <section className="home-page-section home-page-section--record" aria-label="오늘의 기록">
        <div className="home-record-column">
          <h1 className="home-section-title">기록</h1>
          <article className="record-card">
            <h2>오늘의 기록을 남겨보세요.</h2>
            <label className="record-editor-label" htmlFor="home-record-input">기록 내용</label>
            <div className="record-editor">
              <textarea id="home-record-input" maxLength={2000} value={record} disabled={formLocked} onChange={(event) => setRecord(event.target.value)} placeholder={'오늘은 어떤 하루였나요?\n자유롭게 작성해보세요.'} />
              <span>{recordLength.toLocaleString()} / 2,000</span>
            </div>
            <div className="record-label"><strong>사진 추가</strong><small>사진을 선택해 추가하세요. 최대 3개</small></div>
            <label className="record-dropzone"><ImagePlus size={30} /><span>사진 추가</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={formLocked} onChange={appendFiles} /></label>
            {files.length > 0 && (
              <ul className="record-file-list">
                {files.map((file, index) => (
                  <li key={`${file.name}-${file.size}-${index}`}>
                    <span>{file.name}</span>
                    <button type="button" aria-label={`${file.name} 제거`} disabled={formLocked} onClick={() => setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}>제거</button>
                  </li>
                ))}
              </ul>
            )}
            <div className="record-attachments">
              <label className="file-upload"><Upload size={17} /> 파일 업로드<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={formLocked} onChange={appendFiles} /></label>
            </div>
            {error && <p className="record-error" role="alert">{error}</p>}
            {failedExperienceId && (
              <div className="record-recovery-actions">
                {uploadRetryContext && (
                  <button className="record-retry" type="button" disabled={submitting || discarding} onClick={() => void retryUploads()}>
                    실패한 파일 {uploadRetryContext.pending.length}개 다시 업로드
                  </button>
                )}
                {analysisRetryId && (
                  <button className="record-retry" type="button" disabled={submitting || discarding} onClick={() => void retryAnalysis()}>
                    같은 초안 다시 분석하기
                  </button>
                )}
                <button className="record-discard" type="button" disabled={submitting || discarding} onClick={() => void discardDraft()}>
                  {discarding ? '초안 버리는 중…' : '초안 버리기'}
                </button>
              </div>
            )}
            <button className="record-submit" disabled={formLocked || (!record.trim() && files.length === 0)} onClick={() => void submitRecord()}>{submitting ? '업로드·분석 중…' : 'AI로 경험 정리하기'}</button>
          </article>
        </div>

        <article className="achievement-showcase">
          <span className="showcase-count">1 / {Math.max(1, unlocked.length)}</span>
          <div className="trophy-art"><span>🏆</span></div>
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
