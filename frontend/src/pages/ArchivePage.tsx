import {
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  Download,
  FileText,
  Globe2,
  ImagePlus,
  LockKeyhole,
  MoreVertical,
  PencilLine,
  Plus,
  Search,
  Sparkles,
  Tag,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useExperienceMutations, useExperiencesQuery } from '../hooks/useCampusData';
import { createAttachmentSignedUrl } from '../services/api';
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
  onOpenStorage,
}: {
  cards: ExperienceCard[];
  onOpenStorage: () => void;
}) {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthCards = cards.filter((card) => card.date.startsWith(currentMonth));
  const fileCount = cards.filter((card) => card.evidenceName).length;
  const popularCategories = Object.entries(
    cards.reduce<Record<string, number>>((counts, card) => {
      counts[card.category] = (counts[card.category] ?? 0) + 1;
      return counts;
    }, {}),
  ).sort(([, left], [, right]) => right - left).slice(0, 5);
  const goal = 8;
  const progress = Math.min(100, Math.round((monthCards.length / goal) * 100));

  return (
    <>

      <section className="archive-home-metrics" aria-label="아카이브 요약">
        <article><span><FileText /></span><div><small>전체 기록</small><strong>{cards.length}<em>개</em></strong><p>차곡차곡 쌓인 경험</p></div></article>
        <article><span><CalendarDays /></span><div><small>이번 달 기록</small><strong>{monthCards.length}<em>개</em></strong><p>이번 달에 남긴 순간</p></div></article>
        <article><span><ImagePlus /></span><div><small>첨부 자료</small><strong>{fileCount}<em>개</em></strong><p>업로드한 이미지</p></div></article>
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
            <header><Tag size={16} /><h2>자주 기록한 분류</h2></header>
            <div>
              {popularCategories.map(([category, count]) => (
                <span key={category}>#{categoryLabels[category as ActivityCategory]} {count}</span>
              ))}
              {popularCategories.length === 0 && <span>기록을 추가하면 분류가 표시됩니다.</span>}
            </div>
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
            <p>저장된 {recordCount}개의 기록 중 하나를 선택해 내용을 수정할 수 있어요.</p>
          </div>
          <button type="button" onClick={onEdit}><PencilLine size={14} /> 기록 수정</button>
        </article>
        <article className="archive-record-choice-card is-create">
          <span><Plus size={29} /></span>
          <div>
            <small>NEW EXPERIENCE</small>
            <h2>새로운 기록 추가</h2>
            <p>오늘의 경험과 배운 점을 직접 입력해 새로운 기록으로 남겨보세요.</p>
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
  const { addExperience, removeExperience, updateExperience } = useExperienceMutations();
  const isEditing = Boolean(initialCard);
  const [title, setTitle] = useState(initialCard?.title ?? '');
  const [date, setDate] = useState(initialCard?.date ?? new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState<ActivityCategory>(initialCard?.category ?? 'study');
  const [detail, setDetail] = useState(initialCard?.detail ?? '');
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !detail.trim()) return;
    setSubmitting(true);
    setError('');
    const description = detail.trim();
    const values = {
      title: title.trim(),
      date,
      category,
      summary: description.slice(0, 160),
      detail: description,
      evidenceName: initialCard?.evidenceName,
      points: 0,
      visibility: 'private',
      accent: '#4d82d7',
    } as const;

    try {
      if (initialCard) {
        await updateExperience({
          ...initialCard,
          ...values,
          points: initialCard.points,
          visibility: initialCard.visibility,
          accent: initialCard.accent,
        });
      } else {
        await addExperience(values);
      }
      setSaved(true);
      window.setTimeout(onSaved, 500);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '기록을 저장하지 못했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const remove = async () => {
    if (!initialCard || !window.confirm('이 기록을 휴지통으로 옮길까요?')) return;
    setSubmitting(true);
    setError('');
    try {
      await removeExperience(initialCard);
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '기록을 삭제하지 못했습니다.');
    } finally {
      setSubmitting(false);
    }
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
          <p>{isEditing ? '기존 경험의 내용을 확인하고 필요한 부분을 수정하세요.' : '오늘의 경험을 구체적으로 남겨보세요.'}</p>
        </div>
        <div className="archive-record-form__actions">
          {isEditing && <button type="button" className="is-danger" disabled={submitting} onClick={() => void remove()}><Trash2 size={14} /> 휴지통</button>}
          <button type="submit" disabled={submitting}>{submitting ? '저장 중…' : isEditing ? '수정 저장' : '기록 저장'}</button>
        </div>
      </header>

      <section>
        <div className="archive-form-section-title"><span>01</span><div><h2>기본 정보</h2><p>경험을 가장 잘 설명하는 정보를 입력해 주세요.</p></div></div>
        <div className="archive-form-fields">
          <label className="is-wide"><span>기록 제목</span><input required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="경험의 제목을 입력하세요" /></label>
          <label><span>분류</span><select value={category} onChange={(event) => setCategory(event.target.value as ActivityCategory)}><option value="study">Study</option><option value="play">Play</option><option value="community">Crew</option><option value="project">Project</option><option value="career">Career</option></select></label>
          <label><span>날짜</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
          <label className="is-wide"><span>기록 내용</span><textarea required maxLength={500} value={detail} onChange={(event) => setDetail(event.target.value)} placeholder="무엇을 했고 무엇을 배웠는지 자유롭게 기록하세요." /></label>
        </div>
      </section>

      <section>
        <div className="archive-form-section-title"><span>02</span><div><h2>사진 및 자료</h2><p>증빙 이미지는 홈의 AI 기록에서 안전하게 업로드할 수 있습니다.</p></div></div>
        <div className="archive-record-upload">
          <ImagePlus size={32} />
          <strong>{initialCard?.evidenceName || '첨부된 자료 없음'}</strong>
          <span>{initialCard ? '기존 첨부 자료는 내용 수정 후에도 유지됩니다.' : '이미지는 홈의 AI 기록에서 첨부할 수 있습니다.'}</span>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
      </section>
    </form>
  );
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function StorageDetail({ card, onClose }: { card: ExperienceCard; onClose: () => void }) {
  const { publishExperience, withdrawExperience } = useExperienceMutations();
  const attachments = useMemo(() => card.attachments ?? [], [card.attachments]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [acknowledged, setAcknowledged] = useState(false);
  const [publicationBusy, setPublicationBusy] = useState<'publish' | 'withdraw' | null>(null);
  const [publicationError, setPublicationError] = useState('');
  const publicationReady = Boolean(
    card.publication?.stagedSnapshotId &&
    card.publication.stagedSourceVersion === card.version,
  );
  const publicationBlocked = card.publication?.reviewStatus === 'blocked';

  useEffect(() => {
    let active = true;
    void Promise.all(attachments.map(async (attachment) => {
      try {
        return [attachment.id, await createAttachmentSignedUrl(attachment.storageKey)] as const;
      } catch {
        return [attachment.id, ''] as const;
      }
    })).then((entries) => {
      if (active) setSignedUrls(Object.fromEntries(entries));
    });
    return () => {
      active = false;
    };
  }, [attachments]);

  useEffect(() => {
    setAcknowledged(false);
    setPublicationError('');
  }, [card.id, card.version]);

  const publish = async () => {
    setPublicationBusy('publish');
    setPublicationError('');
    try {
      await publishExperience(card, acknowledged);
      setAcknowledged(false);
    } catch (cause) {
      setPublicationError(cause instanceof Error ? cause.message : '경험을 공개하지 못했습니다.');
    } finally {
      setPublicationBusy(null);
    }
  };

  const withdraw = async () => {
    setPublicationBusy('withdraw');
    setPublicationError('');
    try {
      await withdrawExperience(card);
    } catch (cause) {
      setPublicationError(cause instanceof Error ? cause.message : '경험 공개를 철회하지 못했습니다.');
    } finally {
      setPublicationBusy(null);
    }
  };

  const preview = attachments.find((attachment) =>
    attachment.mime.startsWith('image/') && signedUrls[attachment.id]);

  return (
    <section className="archive-storage-detail">
      <button className="archive-detail-close" type="button" onClick={onClose} aria-label="상세 닫기"><X /></button>
      <div className="archive-detail-media">
        <div className="archive-detail-gallery">
          <figure className="archive-storage-thumb">
            {preview
              ? <img src={signedUrls[preview.id]} alt={`${card.title} 첨부 이미지`} />
              : <span>{attachments.length ? '미리보기를 불러오는 중입니다.' : '첨부 이미지가 없습니다.'}</span>}
          </figure>
        </div>
        <div className="archive-detail-resources">
          <article>
            <header><FileText size={17} /><h3>파일 목록</h3><b>{attachments.length}</b></header>
            {attachments.map((attachment) => (
              <p key={attachment.id}>
                <span>{attachment.originalName}</span>
                <small>{formatBytes(attachment.size)}</small>
                {signedUrls[attachment.id] && (
                  <a href={signedUrls[attachment.id]} target="_blank" rel="noreferrer" aria-label={`${attachment.originalName} 열기`}>
                    <Download size={14} />
                  </a>
                )}
              </p>
            ))}
            {attachments.length === 0 && <p><span>첨부된 파일이 없습니다.</span></p>}
          </article>
        </div>
        <div className="archive-detail-tags"><strong>분류</strong><span>#{categoryLabels[card.category]}</span>{card.organization && <span>#{card.organization}</span>}</div>
      </div>
      <article className="archive-detail-copy">
        <header><span>{categoryLabels[card.category]}</span><time>{prettyDate(card.date)}</time><small>내 기록</small></header>
        <h1>{card.title}</h1>
        <p className="archive-detail-lead">{card.summary}</p>
        <section className="archive-publication" data-visibility={card.visibility}>
          <header>
            <span>{card.visibility === 'public' ? <Globe2 size={17} /> : <LockKeyhole size={17} />} 공개 상태</span>
            <strong>{card.visibility === 'public' ? '전체 공개' : '비공개'}</strong>
          </header>
          {card.visibility === 'public' && publicationReady && (
            <p>수정한 최신 기록은 아직 공개본에 반영되지 않았습니다.</p>
          )}
          {card.visibility === 'private' && !publicationReady && (
            <p>최신 공개본을 준비하는 중입니다. 잠시 후 새로고침해주세요.</p>
          )}
          {publicationBlocked && (
            <p>안전 검토에서 차단되어 이 기록은 공개할 수 없습니다.</p>
          )}
          {publicationReady && !publicationBlocked && (
            <label>
              <input
                type="checkbox"
                checked={acknowledged}
                disabled={publicationBusy !== null}
                onChange={(event) => setAcknowledged(event.target.checked)}
              />
              <span>제목과 기록 내용에 개인정보가 없는지 확인했으며 공개에 동의합니다.</span>
            </label>
          )}
          <div className="archive-publication__actions">
            {publicationReady && !publicationBlocked && (
              <button
                type="button"
                disabled={!acknowledged || publicationBusy !== null}
                onClick={() => void publish()}
              >
                <Globe2 size={15} />
                {publicationBusy === 'publish'
                  ? '공개 처리 중…'
                  : card.visibility === 'public' ? '수정본 공개' : '경험 공개'}
              </button>
            )}
            {card.visibility === 'public' && (
              <button
                type="button"
                className="is-secondary"
                disabled={publicationBusy !== null}
                onClick={() => void withdraw()}
              >
                <LockKeyhole size={15} />
                {publicationBusy === 'withdraw' ? '철회 처리 중…' : '공개 철회'}
              </button>
            )}
          </div>
          {publicationError && <p className="form-error" role="alert">{publicationError}</p>}
        </section>
        <section><h2>상세 기록</h2><p>{card.detail}</p></section>
        {card.organization && <section><h2>기관·단체</h2><p>{card.organization}</p></section>}
      </article>
    </section>
  );
}

function ArchiveStorage({ cards, selected, onSelect, onClose }: { cards: ExperienceCard[]; selected: string | null; onSelect: (id: string) => void; onClose: () => void }) {
  const [filter, setFilter] = useState<StorageFilter>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const visible = cards
    .filter((card) => (filter === 'all' || card.category === filter) &&
      (!query || `${card.title} ${card.summary}`.toLowerCase().includes(query.toLowerCase())))
    .sort((a, b) => sort === 'newest'
      ? b.createdAt.localeCompare(a.createdAt)
      : a.createdAt.localeCompare(b.createdAt));
  const selectedCard = cards.find((card) => card.id === selected);

  if (selectedCard) return <StorageDetail card={selectedCard} onClose={onClose} />;

  return (
    <section className="archive-storage">
      <header><div><small>MY COLLECTION</small><h1>저장소</h1><p>기록에 첨부한 사진과 자료를 한눈에 살펴보세요.</p></div><label><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="저장 자료 검색" /></label></header>
      <div className="archive-storage-toolbar">
        <div>{([['all', '전체'], ['play', 'Play'], ['study', 'Study'], ['community', 'Crew']] as const).map(([id, label]) => <button type="button" key={id} className={filter === id ? 'is-active' : ''} onClick={() => setFilter(id)}>{label}</button>)}</div>
        <select aria-label="저장소 정렬" value={sort} onChange={(event) => setSort(event.target.value as 'newest' | 'oldest')}><option value="newest">최신순</option><option value="oldest">오래된순</option></select>
      </div>
      <div className="archive-storage-grid">
        {visible.map((card, index) => (
          <button type="button" className={`archive-storage-card is-${card.category}`} key={card.id} onClick={() => onSelect(card.id)}>
            <span className={`archive-storage-thumb is-${index % 8}`} aria-hidden="true"><em>{card.evidenceName ? 'FILE' : categoryLabels[card.category]}</em></span>
            <span className="archive-storage-card__copy">
              <small>{categoryLabels[card.category]}</small>
              <strong>{card.title}</strong>
              <p>{card.summary}</p>
              <em className={`archive-storage-card__visibility is-${card.visibility}`}>
                {card.visibility === 'public' ? <Globe2 size={11} /> : <LockKeyhole size={11} />}
                {card.visibility === 'public' ? '공개' : '비공개'}
              </em>
            </span>
            <MoreVertical size={17} />
          </button>
        ))}
        {visible.length === 0 && <div className="archive-record-selector-empty"><Search size={24} /><strong>저장된 기록이 없습니다.</strong></div>}
      </div>
    </section>
  );
}

export function ArchivePage() {
  const { data: experiences = [] } = useExperiencesQuery();
  const [activeTab, setActiveTab] = useState<ArchiveTab>('home');
  const [selectedStorage, setSelectedStorage] = useState<string | null>(null);
  const [recordView, setRecordView] = useState<RecordView>('menu');
  const [editingRecord, setEditingRecord] = useState<ExperienceCard | null>(null);
  const sortedCards = useMemo(() => [...experiences].sort((a, b) => b.date.localeCompare(a.date)), [experiences]);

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
          {activeTab === 'home' && <ArchiveHome cards={sortedCards} onOpenStorage={() => changeTab('storage')} />}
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
              onSelect={(id) => {
                setSelectedStorage(id);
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
