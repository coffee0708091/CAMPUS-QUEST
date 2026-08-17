import { ArrowLeft, ImagePlus, LockKeyhole, Plus, Sparkles, Users } from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useApp } from '../../contexts/AppContext';
import type { ActivityCategory, Visibility } from '../../types';
import { Modal } from '../common/Modal';

const categories: Array<{ label: string; value: ActivityCategory }> = [
  { label: 'STUDY', value: 'study' }, { label: 'PLAY', value: 'play' },
  { label: 'CREW', value: 'community' }, { label: 'PROJECT', value: 'project' },
  { label: 'CAREER', value: 'career' },
];
const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

export function ExperienceCardModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { analyzeExperience } = useApp();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ActivityCategory>('study');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [detail, setDetail] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState('');
  const [isAnalyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    if (!selected) return;
    if (!allowedTypes.includes(selected.type)) return setError('JPG, PNG, WebP 이미지만 올릴 수 있습니다.');
    if (selected.size > 5 * 1024 * 1024) return setError('이미지는 5MB 이하여야 합니다.');
    setError('');
    setFile(selected);
    setPreview(URL.createObjectURL(selected));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !detail.trim() || isAnalyzing) return;
    setAnalyzing(true);
    setError('');
    const source = [
      `사용자가 입력한 제목: ${title.trim()}`,
      `사용자가 선택한 분류: ${category}`,
      `활동 날짜: ${date}`,
      `공개 설정: ${visibility}`,
      `경험 내용: ${detail.trim()}`,
    ].join('\n');
    try {
      await analyzeExperience(source, file);
      setTitle('');
      setDetail('');
      setFile(undefined);
      setPreview('');
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'AI 분석에 실패했습니다.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <Modal open={open} onClose={isAnalyzing ? () => undefined : onClose} title="경험 AI 분석" description="설명과 사진을 AI가 분석해 경험 카드로 정리합니다." width="lg">
      <form className="experience-entry-form" onSubmit={submit}>
        <section className="experience-form-card experience-form-main">
          <div className="experience-form-heading"><h3>기본 정보</h3><p>AI가 참고할 활동 내용을 입력해 주세요.</p></div>
          <label className="experience-field"><span>제목</span><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="예: 캠퍼스 디자인 동아리 전시" required disabled={isAnalyzing} /></label>
          <div className="experience-field"><span>활동 유형</span><div className="experience-category-pills">{categories.map((item) => <button type="button" key={item.value} className={category === item.value ? 'is-active' : ''} onClick={() => setCategory(item.value)} disabled={isAnalyzing}>{item.label}</button>)}</div></div>
          <div className="experience-field-row">
            <label className="experience-field"><span>활동 날짜</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} required disabled={isAnalyzing} /></label>
            <div className="experience-field"><span>공개 범위</span><div className="experience-visibility"><button type="button" className={visibility === 'private' ? 'is-active' : ''} onClick={() => setVisibility('private')}><LockKeyhole size={13} />PRIVATE</button><button type="button" className={visibility === 'public' ? 'is-active' : ''} onClick={() => setVisibility('public')}><Users size={13} />PUBLIC</button></div></div>
          </div>
          <label className="experience-field"><span>경험 내용</span><textarea value={detail} onChange={(event) => setDetail(event.target.value)} rows={5} maxLength={1800} required disabled={isAnalyzing} /></label>
        </section>
        <section className="experience-form-card experience-photo-card">
          <div className="experience-form-heading"><h3>분석할 사진</h3><p>선택 사항 · JPG, PNG, WebP · 최대 5MB</p></div>
          <label className={`experience-photo-drop ${preview ? 'has-preview' : ''}`}>{preview ? <img src={preview} alt="preview" /> : <><ImagePlus size={28} /><strong>사진을 클릭해 추가</strong></>}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} disabled={isAnalyzing} /></label>
          {file && <p className="experience-file-name">{file.name}</p>}
          <button type="button" className="experience-photo-add" disabled={isAnalyzing} onClick={() => document.querySelector<HTMLInputElement>('.experience-photo-drop input')?.click()}><Plus size={14} />사진 추가</button>
        </section>
        {error && <p className="signup-error" role="alert">{error}</p>}
        <footer className="experience-form-actions"><button type="button" onClick={onClose} disabled={isAnalyzing}><ArrowLeft size={15} />취소</button><button type="submit" disabled={isAnalyzing || !title.trim() || !detail.trim()}><Sparkles size={15} />{isAnalyzing ? 'AI가 분석하는 중...' : 'AI로 분석하고 저장'}</button></footer>
      </form>
    </Modal>
  );
}
