import { useState, type FormEvent } from 'react';
import { useCrewMutations } from '../../hooks/useCampusData';
import type { Visibility } from '../../types';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

export function CreateCrewModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { addCrew } = useCrewMutations();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [capacity, setCapacity] = useState(6);
  const [tags, setTags] = useState('');
  const [nextActivity, setNextActivity] = useState('일정 미정 · 첫 모임에서 함께 결정');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !description.trim()) return;

    setSubmitting(true);
    setError('');
    try {
      await addCrew({
        name: name.trim(),
        description: description.trim(),
        visibility,
        capacity,
        tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean),
        nextActivity,
      });
      setName('');
      setDescription('');
      setTags('');
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '크루를 만들지 못했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="새 CREW 만들기" description="크루 소개와 첫 활동을 정해 멤버를 모아보세요.">
      <form className="form-grid" onSubmit={submit}>
        <label className="field field--wide">
          <span>크루 이름 *</span>
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={40} required />
        </label>
        <label className="field field--wide">
          <span>소개 *</span>
          <textarea rows={4} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={180} required />
        </label>
        <label className="field">
          <span>공개 범위</span>
          <select value={visibility} onChange={(event) => setVisibility(event.target.value as Visibility)}>
            <option value="public">공개</option>
            <option value="private">비공개</option>
          </select>
        </label>
        <label className="field">
          <span>정원</span>
          <input type="number" min={2} max={30} value={capacity} onChange={(event) => setCapacity(Number(event.target.value))} />
        </label>
        <label className="field field--wide">
          <span>태그</span>
          <input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="예: 개발, 산책, 주말" />
        </label>
        <label className="field field--wide">
          <span>첫 활동</span>
          <input value={nextActivity} onChange={(event) => setNextActivity(event.target.value)} maxLength={160} />
        </label>
        {error && <p className="form-error field--wide" role="alert">{error}</p>}
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>취소</Button>
          <Button type="submit" disabled={submitting}>{submitting ? '만드는 중…' : '크루 만들기'}</Button>
        </div>
      </form>
    </Modal>
  );
}
