import { FileText, Sparkles } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '../../contexts/AppContext';
import { confirmExperience } from '../../services/api';
import type { ActivityCategory, ActivityType, EvidenceType } from '../../types';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

interface ExperienceCardModalProps {
  open: boolean;
  onClose: () => void;
}

const categoryOptions: Array<{ value: ActivityCategory; label: string }> = [
  { value: 'study', label: 'STUDY · 공부' },
  { value: 'play', label: 'PLAY · 취미/여가' },
  { value: 'community', label: 'COMMUNITY · 공동체' },
  { value: 'project', label: 'PROJECT · 프로젝트' },
  { value: 'career', label: 'CAREER · 진로/취업' },
];

const activityTypeOptions: Array<{ value: ActivityType; label: string }> = [
  { value: 'project', label: '프로젝트' },
  { value: 'competition', label: '대회·공모전' },
  { value: 'club', label: '동아리' },
  { value: 'course', label: '수업·학습' },
  { value: 'volunteer', label: '봉사' },
  { value: 'internship', label: '인턴십' },
  { value: 'part_time', label: '아르바이트' },
  { value: 'research', label: '연구' },
  { value: 'certificate', label: '자격·인증' },
  { value: 'other', label: '기타' },
];

const evidenceTypeOptions: Array<{ value: EvidenceType; label: string }> = [
  { value: 'text_only', label: '텍스트 기록' },
  { value: 'photo', label: '사진' },
  { value: 'participation_document', label: '참여 문서' },
  { value: 'result_document', label: '결과물 문서' },
  { value: 'certificate', label: '수료증·인증서' },
  { value: 'presentation', label: '발표 자료' },
  { value: 'link', label: '링크' },
  { value: 'other', label: '기타' },
];

export function ExperienceCardModal({ open, onClose }: ExperienceCardModalProps) {
  const { candidate, clearCandidate, refreshServerData } = useApp();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ActivityCategory>('study');
  const [activityType, setActivityType] = useState<ActivityType>('other');
  const [date, setDate] = useState('');
  const [organization, setOrganization] = useState('');
  const [description, setDescription] = useState('');
  const [evidenceType, setEvidenceType] = useState<EvidenceType>('text_only');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!candidate) return;
    setTitle(candidate.title);
    setCategory(candidate.category);
    setActivityType(candidate.activity_type);
    setDate(candidate.activity_date ?? '');
    setOrganization(candidate.organization ?? '');
    setDescription(candidate.description);
    setEvidenceType(candidate.evidence_type);
    setError('');
  }, [candidate]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!candidate || !title.trim() || !description.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      await confirmExperience({
        experienceId: candidate.id,
        expectedVersion: candidate.version,
        title: title.trim(),
        category,
        activityType,
        activityDate: date || null,
        organization: organization.trim() || null,
        description: description.trim(),
        evidenceType,
      });
      clearCandidate();
      await refreshServerData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '경험을 확정하지 못했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open && Boolean(candidate)}
      onClose={onClose}
      title="AI가 정리한 경험을 확인해 주세요"
      description="확정하기 전에는 점수와 업적에 반영되지 않습니다. 필요한 항목을 직접 고칠 수 있어요."
      width="lg"
    >
      {candidate && (
        <form className="form-grid" onSubmit={(event) => void handleSubmit(event)}>
          <div className="ai-summary-box field--wide candidate-status">
            <div><Sparkles size={18} /><strong>AI 후보</strong></div>
            <p>신뢰도 {Math.round(candidate.confidence * 100)}% · 버전 {candidate.version}</p>
            {candidate.needs_confirmation && <small>정확도가 낮은 항목을 특히 확인해 주세요.</small>}
          </div>

          <label className="field field--wide">
            <span>경험 제목 *</span>
            <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required />
          </label>
          <label className="field">
            <span>분류 *</span>
            <select value={category} onChange={(event) => setCategory(event.target.value as ActivityCategory)}>
              {categoryOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label className="field">
            <span>활동 유형 *</span>
            <select value={activityType} onChange={(event) => setActivityType(event.target.value as ActivityType)}>
              {activityTypeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label className="field">
            <span>날짜</span>
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </label>
          <label className="field">
            <span>기관·단체</span>
            <input value={organization} onChange={(event) => setOrganization(event.target.value)} maxLength={120} placeholder="없으면 비워두세요" />
          </label>
          <label className="field field--wide">
            <span>경험 설명 *</span>
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} rows={6} required />
          </label>
          <label className="field field--wide">
            <span>증빙 유형</span>
            <select value={evidenceType} onChange={(event) => setEvidenceType(event.target.value as EvidenceType)}>
              {evidenceTypeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>

          {candidate.attachments && candidate.attachments.length > 0 && (
            <div className="candidate-attachments field--wide">
              <strong>첨부된 이미지</strong>
              {candidate.attachments.map((attachment) => (
                <span key={attachment.id}><FileText size={14} /> {attachment.original_name}</span>
              ))}
            </div>
          )}
          {error && <p className="form-error field--wide" role="alert">{error}</p>}
          <div className="modal-actions field--wide">
            <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>나중에 확인</Button>
            <Button type="submit" disabled={submitting}>{submitting ? '확정 중…' : '확정하고 점수 받기'}</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
