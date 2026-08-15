import { useState, type FormEvent } from 'react';
import { useExperiencesQuery, useGoalMutations } from '../../hooks/useCampusData';
import type { ActivityCategory } from '../../types';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

export function CreateGoalModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data: experiences = [] } = useExperiencesQuery();
  const { addGoal } = useGoalMutations();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ActivityCategory>('career');
  const [targetDate, setTargetDate] = useState(() =>
    new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;

    const hasProject = experiences.some((card) => card.category === 'project');
    setSubmitting(true);
    setError('');
    try {
      await addGoal({
        title: title.trim(),
        category,
        targetDate,
        required: [
          { id: crypto.randomUUID(), label: '목표를 구체적인 결과물로 정의하기', done: false, source: 'personal' },
          { id: crypto.randomUUID(), label: '현재 경험 카드에서 활용할 강점 3개 찾기', done: false, source: 'personal' },
          { id: crypto.randomUUID(), label: hasProject ? '기존 프로젝트를 목표와 연결해 정리하기' : '작은 프로젝트 1개 시작하기', done: false, source: 'personal' },
        ],
        optional: [
          { id: crypto.randomUUID(), label: '관련 크루 또는 선배에게 피드백 받기', done: false, source: 'community' },
          { id: crypto.randomUUID(), label: '완료 후 경험 카드로 회고 남기기', done: false, source: 'personal' },
        ],
      });
      setTitle('');
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '목표를 만들지 못했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="새 목표 설정" description="목표·영역과 프로젝트 기록 유무를 바탕으로 자가진단용 예시 체크리스트를 만듭니다.">
      <form className="form-grid" onSubmit={submit}>
        <label className="field field--wide">
          <span>목표 *</span>
          <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} placeholder="예: 겨울방학 전에 포트폴리오 완성" required />
        </label>
        <label className="field">
          <span>영역</span>
          <select value={category} onChange={(event) => setCategory(event.target.value as ActivityCategory)}>
            <option value="study">학업</option>
            <option value="play">취미</option>
            <option value="community">커뮤니티</option>
            <option value="project">프로젝트</option>
            <option value="career">진로·취업</option>
          </select>
        </label>
        <label className="field">
          <span>목표일</span>
          <input type="date" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} />
        </label>
        {error && <p className="form-error field--wide" role="alert">{error}</p>}
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>취소</Button>
          <Button type="submit" disabled={submitting}>{submitting ? '만드는 중…' : '목표 만들기'}</Button>
        </div>
      </form>
    </Modal>
  );
}
