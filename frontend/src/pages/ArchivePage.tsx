import {
  ArrowLeft,
  Bookmark,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Heart,
  ImagePlus,
  Link2,
  MoreVertical,
  PencilLine,
  Plus,
  Search,
  Sparkles,
  Tag,
  Target,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { useApp } from '../contexts/AppContext';
import type { ActivityCategory, ExperienceCard } from '../types';
import '../styles/archive-figma.css';
import '../styles/archive-redesign.css';

type ArchiveTab = 'home' | 'records' | 'storage';
type StorageFilter = 'all' | 'play' | 'study' | 'community';
type RecordView = 'menu' | 'create' | 'select' | 'edit';

const tabItems: Array<{ id: ArchiveTab; label: string }> = [
  { id: 'home', label: '홈' },
  { id: 'records', label: '기록' },
  { id: 'storage', label: '저장소' },
];

const categoryLabels: Record<ActivityCategory, string> = {
  study: 'Study',
  play: 'Play',
  community: 'Crew',
  project: 'Project',
  career: 'Career',
};

function prettyDate(date: string) {
  return date.replaceAll('-', '.');
}

function ArchiveHome({
  cards,
  onRecord,
  onOpenStorage,
}: {
  cards: ExperienceCard[];
  onRecord: () => void;
  onOpenStorage: () => void;
}) {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthCards = cards.filter((card) => card.date.startsWith(currentMonth));
  const fileCount = cards.filter((card) => card.evidenceName).length;
  const goal = 8;
  const progress = Math.min(100, Math.round((monthCards.length / goal) * 100));

  return (
    <>

      <section className="archive-home-metrics" aria-label="아카이브 요약">
        <article><span><FileText /></span><div><small>전체 기록</small><strong>{cards.length}<em>개</em></strong><p>차곡차곡 쌓인 경험</p></div></article>
        <article><span><CalendarDays /></span><div><small>이번 달 기록</small><strong>{monthCards.length}<em>개</em></strong><p>이번 달에 남긴 순간</p></div></article>
        <article><span><ImagePlus /></span><div><small>첨부 자료</small><strong>{fileCount}<em>개</em></strong><p>사진·문서·링크</p></div></article>
        <article><span><Sparkles /></span><div><small>누적 포인트</small><strong>{cards.reduce((sum, card) => sum + card.points, 0)}<em>P</em></strong><p>기록으로 만든 성장</p></div></article>
      </section>

      <div className="archive-home-grid">
        <section className="archive-home-recent">
          <header><div><small>RECENT RECORDS</small><h2>최근 기록</h2></div><button type="button" onClick={onOpenStorage}>모두 보기 <ChevronRight size={15} /></button></header>
          <div>
            {cards.slice(0, 4).map((card, index) => (
              <article key={card.id}>
                <span className={`archive-record-icon is-${card.category}`}>{index + 1}</span>
                <div><small>{categoryLabels[card.category]} · {prettyDate(card.date)}</small><h3>{card.title}</h3><p>{card.summary}</p></div>
                <strong>+{card.points}P</strong>
              </article>
            ))}
          </div>
        </section>

        <aside className="archive-home-side">
          <article className="archive-month-goal">
            <header><span><Target size={18} /></span><div><small>MONTHLY GOAL</small><h2>이번 달 기록 목표</h2></div></header>
            <div><strong>{monthCards.length}</strong><span>/ {goal}개의 경험</span></div>
            <div className="archive-goal-track"><span style={{ width: `${progress}%` }} /></div>
            <p>{progress >= 100 ? '이번 달 목표를 달성했어요!' : `${goal - monthCards.length}개만 더 기록하면 목표를 달성해요.`}</p>
          </article>
          <article className="archive-tag-cloud">
            <header><Tag size={16} /><h2>자주 기록한 태그</h2></header>
            <div><span>#데이터분석</span><span>#스터디</span><span>#프로젝트</span><span>#캠퍼스</span><span>#성장기록</span></div>
          </article>
        </aside>
      </div>
    </>
  );
}

function ArchiveRecordChoice({
  recordCount,
  onEdit,
  onCreate,
}: {
  recordCount: number;
  onEdit: () => void;
  onCreate: () => void;
}) {
  return (
    <section className="archive-record-choice">
      <header>
        <small>RECORD MANAGEMENT</small>
        <h1>기록 관리</h1>
        <p>기존 경험을 다듬거나 새로운 순간을 아카이브에 추가해보세요.</p>
      </header>
      <div>
        <article className="archive-record-choice-card is-edit">
          <span><PencilLine size={28} /></span>
          <div>
            <small>EDIT EXPERIENCE</small>
            <h2>기존 기록 수정</h2>
            <p>저장된 {recordCount}개의 기록 중 하나를 선택해 내용과 첨부 자료를 수정할 수 있어요.</p>
          </div>
          <button type="button" onClick={onEdit}><PencilLine size={14} /> 기록 수정</button>
        </article>
        <article className="archive-record-choice-card is-create">
          <span><Plus size={29} /></span>
          <div>
            <small>NEW EXPERIENCE</small>
            <h2>새로운 기록 추가</h2>
            <p>오늘의 경험과 배운 점을 사진·파일과 함께 새로운 기록으로 남겨보세요.</p>
          </div>
          <button type="button" onClick={onCreate}><Plus size={14} /> 기록 추가</button>
        </article>
      </div>
    </section>
  );
}

function ArchiveRecordSelector({
  cards,
  onSelect,
  onBack,
}: {
  cards: ExperienceCard[];
  onSelect: (card: ExperienceCard) => void;
  onBack: () => void;
}) {
  const [query, setQuery] = useState('');
  const visible = cards.filter((card) =>
    !query || `${card.title} ${card.summary}`.toLocaleLowerCase('ko-KR').includes(query.toLocaleLowerCase('ko-KR')),
  );

  return (
    <section className="archive-record-selector">
      <header>
        <button type="button" className="archive-record-back" onClick={onBack}><ArrowLeft size={15} /> 기록 관리</button>
        <div><small>SELECT EXPERIENCE</small><h1>수정할 기록 선택</h1><p>수정하려는 기록을 선택하면 기존 내용이 입력된 편집 화면으로 이동합니다.</p></div>
        <label><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="기록 검색" /></label>
      </header>
      <div className="archive-record-selector-list">
        {visible.map((card) => (
          <article key={card.id}>
            <span className={`archive-record-icon is-${card.category}`}>{card.title.slice(0, 1)}</span>
            <div><small>{categoryLabels[card.category]} · {prettyDate(card.date)}</small><h2>{card.title}</h2><p>{card.summary}</p></div>
            <button type="button" onClick={() => onSelect(card)}><PencilLine size={14} /> 수정하기</button>
          </article>
        ))}
        {visible.length === 0 && (
          <div className="archive-record-selector-empty"><Search size={24} /><strong>조건에 맞는 기록이 없습니다.</strong></div>
        )}
      </div>
    </section>
  );
}

function ArchiveRecordForm({
  initialCard,
  onSaved,
  onBack,
}: {
  initialCard?: ExperienceCard;
  onSaved: () => void;
  onBack: () => void;
}) {
  const { addExperience, updateExperience } = useApp();
  const isEditing = Boolean(initialCard);
  const [title, setTitle] = useState(initialCard?.title ?? '');
  const [date, setDate] = useState(initialCard?.date ?? new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState<ActivityCategory>(initialCard?.category ?? 'study');
  const [summary, setSummary] = useState(initialCard?.summary ?? '');
  const [detail, setDetail] = useState(initialCard?.detail ?? '');
  const [evidenceName, setEvidenceName] = useState(initialCard?.evidenceName ?? '');
  const [saved, setSaved] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !summary.trim()) return;
    const values = {
      title: title.trim(),
      date,
      category,
      summary: summary.trim(),
      detail: detail.trim() || summary.trim(),
      evidenceName: evidenceName || undefined,
      points: 120,
      visibility: 'public',
      accent: '#4d82d7',
    } as const;

    if (initialCard) {
      updateExperience({
        ...initialCard,
        ...values,
        points: initialCard.points,
        visibility: initialCard.visibility,
        accent: initialCard.accent,
      });
    } else {
      addExperience(values);
    }
    setSaved(true);
    window.setTimeout(() => {
      setSaved(false);
      onSaved();
    }, 700);
  };

  return (
    <form className="archive-record-form" onSubmit={submit}>
      {saved && <div className="archive-save-toast">{isEditing ? '수정한 기록이 저장되었습니다.' : '기록이 아카이브에 저장되었습니다.'}</div>}
      <div className="archive-record-form__back-row">
        <button type="button" className="archive-record-back" onClick={onBack}>
          <ArrowLeft size={15} /> {isEditing ? '기록 선택' : '기록 관리'}
        </button>
      </div>
      <header>
        <div>
          <small>{isEditing ? 'EDIT EXPERIENCE' : 'NEW EXPERIENCE'}</small>
          <h1>{isEditing ? '경험 기록 수정하기' : '경험 기록하기'}</h1>
          <p>{isEditing ? '기존 경험의 내용과 자료를 확인하고 필요한 부분을 수정하세요.' : '오늘의 경험을 구체적인 자료와 함께 남겨보세요.'}</p>
        </div>
        <button type="submit">{isEditing ? '수정 저장' : '기록 저장'}</button>
      </header>

      <section>
        <div className="archive-form-section-title"><span>01</span><div><h2>기본 정보</h2><p>경험을 가장 잘 설명하는 정보를 입력해 주세요.</p></div></div>
        <div className="archive-form-fields">
          <label className="is-wide"><span>기록 제목</span><input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="경험의 제목을 입력하세요" /></label>
          <label><span>분류</span><select value={category} onChange={(event) => setCategory(event.target.value as ActivityCategory)}><option value="study">Study</option><option value="play">Play</option><option value="community">Crew</option><option value="project">Project</option><option value="career">Career</option></select></label>
          <label><span>날짜</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
          <label className="is-wide"><span>한 줄 요약</span><input required value={summary} onChange={(event) => setSummary(event.target.value)} placeholder="무엇을 경험했는지 한 문장으로 남겨보세요" /></label>
          <label className="is-wide"><span>상세 기록</span><textarea value={detail} onChange={(event) => setDetail(event.target.value)} placeholder="배운 점, 어려웠던 점, 다음에 시도하고 싶은 것을 자유롭게 기록하세요." /></label>
        </div>
      </section>

      <section>
        <div className="archive-form-section-title"><span>02</span><div><h2>사진 및 자료</h2><p>기억을 생생하게 만드는 사진, 파일, 링크를 함께 보관해요.</p></div></div>
        <label className="archive-record-upload">
          <ImagePlus size={32} />
          <strong>{evidenceName || '사진 또는 파일을 이곳에 놓아주세요'}</strong>
          <span>PNG, JPG, PDF · 최대 20MB</span>
          <em><Upload size={15} /> 파일 선택</em>
          <input type="file" onChange={(event) => setEvidenceName(event.target.files?.[0]?.name ?? '')} />
        </label>
        <div className="archive-link-field"><Link2 size={18} /><input aria-label="관련 링크" placeholder="관련 링크를 붙여 넣으세요" /></div>
      </section>
    </form>
  );
}

function StorageDetail({ card, index, onClose }: { card: ExperienceCard; index: number; onClose: () => void }) {
  return (
    <section className="archive-storage-detail">
      <button className="archive-detail-close" type="button" onClick={onClose} aria-label="상세 닫기"><X /></button>
      <div className="archive-detail-media">
        <div className="archive-detail-gallery">
          <button type="button" aria-label="이전 이미지"><ChevronLeft /></button>
          <figure className={`archive-storage-thumb is-${index % 8}`}><span>프로젝트 대표 이미지</span></figure>
          <figure className={`archive-storage-thumb is-${(index + 3) % 8}`}><span>분석 자료 일부</span></figure>
          <button type="button" aria-label="다음 이미지"><ChevronRight /></button>
        </div>
        <div className="archive-detail-resources">
          <article><header><FileText size={17} /><h3>파일 목록</h3><b>4</b></header>{['survey_data.csv', 'data_preprocessing.ipynb', 'analysis_code.py', card.evidenceName || 'result_visualization.png'].map((file) => <p key={file}><span>{file}</span><small>24.3 KB</small><Download size={14} /></p>)}<button type="button"><Download size={15} /> 전체 파일 다운로드</button></article>
          <article><header><Link2 size={17} /><h3>관련 링크</h3><b>3</b></header>{['GitHub 저장소', '발표 자료 (PDF)', '프로젝트 보고서'].map((link) => <p key={link}><span><strong>{link}</strong><small>campus.quest/archive</small></span><ExternalLink size={14} /></p>)}</article>
        </div>
        <div className="archive-detail-tags"><strong>태그</strong><span>#데이터분석</span><span>#Python</span><span>#시각화</span><span>#프로젝트</span></div>
      </div>
      <article className="archive-detail-copy">
        <header><span>{categoryLabels[card.category]}</span><time>{prettyDate(card.date)}</time><small>채원</small><button type="button"><MoreVertical /></button></header>
        <h1>{card.title}</h1>
        <p className="archive-detail-lead">{card.summary}</p>
        <section><h2>핵심 내용</h2><ul><li>수집한 데이터를 정리하고 의미 있는 패턴을 찾았습니다.</li><li>다양한 관점으로 결과를 시각화하고 인사이트를 도출했습니다.</li><li>프로젝트 과정을 팀원들과 공유하고 다음 목표를 정했습니다.</li></ul></section>
        <section><h2>소감</h2><p>{card.detail}</p></section>
        <section><h2>어려운 점 / 극복 과정</h2><ol><li>결측치와 이상치 처리 방법을 비교해 해결</li><li>팀원과의 리뷰를 통해 결과 해석을 보완</li><li>우선순위를 정해 제한된 시간 안에 마무리</li></ol></section>
        <footer><span><Eye size={18} />조회수<strong>124</strong></span><span><Heart size={18} />좋아요<strong>18</strong></span><span><Bookmark size={18} />저장<strong>32</strong></span></footer>
      </article>
    </section>
  );
}

function ArchiveStorage({ cards, selected, onSelect, onClose }: { cards: ExperienceCard[]; selected: number | null; onSelect: (index: number) => void; onClose: () => void }) {
  const [filter, setFilter] = useState<StorageFilter>('all');
  const [query, setQuery] = useState('');
  const repeated = cards.length > 0 ? Array.from({ length: Math.max(8, cards.length) }, (_, index) => cards[index % cards.length]) : [];
  const visible = repeated.filter((card) => (filter === 'all' || card.category === filter) && (!query || `${card.title} ${card.summary}`.toLowerCase().includes(query.toLowerCase())));

  if (selected !== null && repeated[selected]) return <StorageDetail card={repeated[selected]} index={selected} onClose={onClose} />;

  return (
    <section className="archive-storage">
      <header><div><small>MY COLLECTION</small><h1>저장소</h1><p>기록에 첨부한 사진과 자료를 한눈에 살펴보세요.</p></div><label><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="저장 자료 검색" /></label></header>
      <div className="archive-storage-toolbar">
        <div>{([['all', '전체'], ['play', 'Play'], ['study', 'Study'], ['community', 'Crew']] as const).map(([id, label]) => <button type="button" key={id} className={filter === id ? 'is-active' : ''} onClick={() => setFilter(id)}>{label}</button>)}</div>
        <select aria-label="저장소 정렬"><option>최신순</option><option>오래된순</option></select>
      </div>
      <div className="archive-storage-grid">
        {visible.map((card, index) => (
          <button type="button" className={`archive-storage-card is-${card.category}`} key={`${card.id}-${index}`} onClick={() => onSelect(index)}>
            <span className={`archive-storage-thumb is-${index % 8}`} aria-hidden="true"><em>{index % 3 === 0 ? 'PROJECT' : index % 3 === 1 ? 'DATA' : 'NOTE'}</em></span>
            <span className="archive-storage-card__copy"><small>{categoryLabels[card.category]}</small><strong>{card.title}</strong><p>{card.summary}</p></span>
            <MoreVertical size={17} />
          </button>
        ))}
      </div>
    </section>
  );
}

export function ArchivePage() {
  const { state } = useApp();
  const [activeTab, setActiveTab] = useState<ArchiveTab>('home');
  const [selectedStorage, setSelectedStorage] = useState<number | null>(null);
  const [recordView, setRecordView] = useState<RecordView>('menu');
  const [editingRecord, setEditingRecord] = useState<ExperienceCard | null>(null);
  const sortedCards = useMemo(() => [...state.experiences].sort((a, b) => b.date.localeCompare(a.date)), [state.experiences]);

  const changeTab = (tab: ArchiveTab) => {
    setActiveTab(tab);
    setSelectedStorage(null);
    if (tab === 'records') {
      setRecordView('menu');
      setEditingRecord(null);
    }
  };

  return (
    <main className="figma-archive archive-redesign" aria-label="경험 아카이브">
      <header className="archive-page-intro">
        <div className="archive-page-intro__copy">
          <h1>Archive</h1>
          <p>나의 모든 순간을 한 곳에</p>
        </div>
      </header>
      <section className="archive-tabs-shell">
        <nav className="archive-primary-tabs" aria-label="아카이브 메뉴">
          {tabItems.map((tab) => <button type="button" key={tab.id} className={activeTab === tab.id ? 'is-active' : ''} aria-current={activeTab === tab.id ? 'page' : undefined} onClick={() => changeTab(tab.id)}>{tab.label}</button>)}
        </nav>
        <div className="archive-tab-panel" key={activeTab}>
          {activeTab === 'home' && <ArchiveHome cards={sortedCards} onRecord={() => changeTab('records')} onOpenStorage={() => changeTab('storage')} />}
          {activeTab === 'records' && recordView === 'menu' && (
            <ArchiveRecordChoice
              recordCount={sortedCards.length}
              onEdit={() => setRecordView('select')}
              onCreate={() => setRecordView('create')}
            />
          )}
          {activeTab === 'records' && recordView === 'select' && (
            <ArchiveRecordSelector
              cards={sortedCards}
              onBack={() => setRecordView('menu')}
              onSelect={(card) => {
                setEditingRecord(card);
                setRecordView('edit');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}
          {activeTab === 'records' && recordView === 'create' && (
            <ArchiveRecordForm
              key="create-record"
              onBack={() => setRecordView('menu')}
              onSaved={() => setRecordView('menu')}
            />
          )}
          {activeTab === 'records' && recordView === 'edit' && editingRecord && (
            <ArchiveRecordForm
              key={editingRecord.id}
              initialCard={editingRecord}
              onBack={() => setRecordView('select')}
              onSaved={() => {
                setEditingRecord(null);
                setRecordView('menu');
              }}
            />
          )}
          {activeTab === 'storage' && (
            <ArchiveStorage
              cards={sortedCards}
              selected={selectedStorage}
              onSelect={(index) => {
                setSelectedStorage(index);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onClose={() => setSelectedStorage(null)}
            />
          )}
        </div>
      </section>
    </main>
  );
}
