import { FileText, Sparkles, UploadCloud } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { useApp } from '../../contexts/AppContext';
import type { ActivityCategory, Visibility } from '../../types';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

interface ExperienceCardModalProps {
  open: boolean;
  onClose: () => void;
}

const accentByCategory: Record<ActivityCategory, string> = {
  study: 'blue',
  play: 'orange',
  community: 'amber',
  project: 'indigo',
  career: 'green',
};

export function ExperienceCardModal({ open, onClose }: ExperienceCardModalProps) {
  const { addExperience } = useApp();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ActivityCategory>('study');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [detail, setDetail] = useState('');
  const [summary, setSummary] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [evidenceName, setEvidenceName] = useState('');

  const generatedSummary = useMemo(() => {
    if (!detail.trim()) return '';
    const cleaned = detail.trim().replace(/\s+/g, ' ');
    return cleaned.length > 72 ? `${cleaned.slice(0, 72)}…` : cleaned;
  }, [detail]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !detail.trim()) return;

    addExperience({
      title: title.trim(),
      category,
      date,
      summary: summary.trim() || generatedSummary,
      detail: detail.trim(),
      evidenceName: evidenceName || undefined,
      points: evidenceName ? 30 : 20,
      visibility,
      accent: accentByCategory[category],
    });

    setTitle('');
    setCategory('study');
    setDetail('');
    setSummary('');
    setEvidenceName('');
    setVisibility('private');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="새 경험 카드 만들기"
      description="작은 활동도 충분합니다. 기록이 쌓이면 업적과 칭호로 연결됩니다."
      width="lg"
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <label className="field field--wide">
          <span>경험 제목 *</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="예: 첫 해커톤에서 사용자 인터뷰 진행"
            required
          />
        </label>

        <label className="field">
          <span>분류 *</span>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value as ActivityCategory)}
          >
            <option value="study">STUDY · 공부</option>
            <option value="play">PLAY · 취미/여가</option>
            <option value="community">CREW · 커뮤니티</option>
            <option value="project">PROJECT · 프로젝트</option>
            <option value="career">CAREER · 진로/취업</option>
          </select>
        </label>

        <label className="field">
          <span>날짜 *</span>
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
          />
        </label>

        <label className="field field--wide">
          <span>무엇을 했나요? *</span>
          <textarea
            value={detail}
            onChange={(event) => setDetail(event.target.value)}
            placeholder="활동 과정, 맡은 역할, 어려웠던 점, 배운 점을 자유롭게 적어주세요."
            rows={5}
            required
          />
        </label>

        <div className="ai-summary-box field--wide">
          <div>
            <Sparkles size={18} />
            <strong>AI 요약 미리보기</strong>
          </div>
          <p>{summary || generatedSummary || '내용을 입력하면 카드용 한 줄 요약이 나타납니다.'}</p>
          <button
            type="button"
            onClick={() => setSummary(generatedSummary)}
            disabled={!generatedSummary}
          >
            요약 적용
          </button>
        </div>

        <label className="field field--wide">
          <span>카드 요약</span>
          <input
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            placeholder="AI 요약을 적용하거나 직접 수정할 수 있어요."
          />
        </label>

        <label className="upload-field field--wide">
          <UploadCloud size={24} />
          <div>
            <strong>사진·파일 첨부</strong>
            <span>프로토타입에서는 파일명만 저장합니다.</span>
          </div>
          <input
            type="file"
            onChange={(event) => setEvidenceName(event.target.files?.[0]?.name ?? '')}
          />
          {evidenceName && (
            <small>
              <FileText size={14} /> {evidenceName}
            </small>
          )}
        </label>

        <fieldset className="field field--wide radio-fieldset">
          <legend>공개 범위</legend>
          <label>
            <input
              type="radio"
              checked={visibility === 'private'}
              onChange={() => setVisibility('private')}
            />
            <span>
              <strong>나만 보기</strong>
              <small>개인 추억과 학습 기록으로 보관</small>
            </span>
          </label>
          <label>
            <input
              type="radio"
              checked={visibility === 'public'}
              onChange={() => setVisibility('public')}
            />
            <span>
              <strong>공개하기</strong>
              <small>다른 사용자와 크루가 참고할 수 있음</small>
            </span>
          </label>
        </fieldset>

        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={onClose}>
            취소
          </Button>
          <Button type="submit">경험 카드 저장</Button>
        </div>
      </form>
    </Modal>
  );
}
