import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Globe2,
  LockKeyhole,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CreateCrewModal } from '../components/crew/CreateCrewModal';
import { useCrewsQuery, useCrewMutations } from '../hooks/useCampusData';
import './crew-figma.css';
import '../styles/crew-reference.css';

export function CrewPage() {
  const { data: serverCrews = [] } = useCrewsQuery();
  const { toggleCrewJoin } = useCrewMutations();
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'all' | 'joined'>('joined');
  const [slide, setSlide] = useState(0);
  const [changingId, setChangingId] = useState('');
  const [error, setError] = useState('');

  const filtered = useMemo(() => serverCrews.filter((crew) =>
    (scope === 'all' || crew.joined) &&
    (!query || [crew.name, crew.description, ...crew.tags].some((value) =>
      value.toLocaleLowerCase('ko-KR').includes(query.toLocaleLowerCase('ko-KR'))))),
  [query, scope, serverCrews]);
  const pages = Math.max(1, Math.ceil(filtered.length / 4));
  const crews = filtered.slice(slide * 4, slide * 4 + 4);

  const changeScope = (next: 'all' | 'joined') => {
    setScope(next);
    setSlide(0);
  };

  const toggleCrew = async (id: string) => {
    setChangingId(id);
    setError('');
    try {
      await toggleCrewJoin(id);
      setSlide(0);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '크루 참여 상태를 변경하지 못했습니다.');
    } finally {
      setChangingId('');
    }
  };

  return (
    <div className="crew-figma">
      <header className="crew-figma__intro">
        <div className="crew-figma__intro-copy">
          <h1>Crew</h1>
          <p>관심사를 공유하는 친구들과 함께하세요.</p>
        </div>
      </header>

      <div className="crew-tabs-shell crew-tabs-shell--crews">
        <nav className="crew-subnav" aria-label="CREW 하위 메뉴">
          <button type="button" className="is-active" aria-current="page">크루</button>
        </nav>

        <section className="crew-tab-panel crew-main-content">
          <section className="crew-action-grid">
            <article className="crew-action-banner crew-action-banner--join">
              <div><h2>새로운 크루를 만나 보세요</h2><p>관심사가 맞는 공개 크루를 찾아 함께 활동해보세요.</p></div>
              <button type="button" onClick={() => changeScope('all')}><Users size={15} />크루 둘러보기</button>
            </article>
            <article className="crew-action-banner crew-action-banner--create">
              <div><h2>새 크루를 만들어보세요</h2><p>나만의 주제로 친구들과 새로운 활동을 시작해보세요.</p></div>
              <button type="button" onClick={() => setCreateOpen(true)}><Plus size={15} />크루 만들기</button>
            </article>
          </section>

          <section className="crew-reference-list">
            <header>
              <div><h2>{scope === 'all' ? '전체 크루' : '내가 합류한 크루'}</h2><span>{filtered.length} CREWS · {slide + 1}/{pages}</span></div>
              <div>
                <button type="button" className={scope === 'all' ? 'is-active' : ''} onClick={() => changeScope('all')}>ALL</button>
                <button type="button" className={scope === 'joined' ? 'is-active' : ''} onClick={() => changeScope('joined')}>JOINED</button>
              </div>
            </header>

            <label className="crew-main-search">
              <Search size={14} />
              <input value={query} onChange={(event) => { setQuery(event.target.value); setSlide(0); }} placeholder="크루·관심사 검색" />
            </label>
            {error && <p className="form-error" role="alert">{error}</p>}

            <div className="crew-carousel">
              <button type="button" aria-label="이전 크루" className="crew-carousel-arrow is-left" disabled={slide === 0} onClick={() => setSlide((current) => Math.max(0, current - 1))}><ChevronLeft size={20} /></button>
              <div className="crew-reference-grid">
                {crews.map((crew, index) => (
                  <article key={crew.id} className={`crew-reference-card crew-reference-card--${index % 4}`}>
                    <div className="crew-card-cover"><span>{crew.name.slice(0, 2).toUpperCase()}</span><b>#{crew.rank}</b></div>
                    <div className="crew-card-info">
                      <div className="crew-card-title">
                        <div><h3>{crew.name}</h3><span>{crew.visibility === 'public' ? <Globe2 size={12} /> : <LockKeyhole size={12} />} {crew.visibility.toUpperCase()}</span></div>
                        {crew.joined && <em>JOINED</em>}
                      </div>
                      <p>{crew.description}</p>
                      <div className="crew-card-tags">{crew.tags.map((tag) => <span key={tag}>#{tag}</span>)}</div>
                      <div className="crew-card-meta">
                        <span><Users size={13} />{crew.memberCount}/{crew.capacity}</span>
                        <span><CalendarDays size={13} />{crew.nextActivity || '다음 일정 미정'}</span>
                      </div>
                      <div className="crew-member-progress"><i style={{ width: `${Math.min(100, crew.memberCount / crew.capacity * 100)}%` }} /></div>
                      <button type="button" className={crew.joined ? 'is-joined' : ''} disabled={changingId === crew.id || (!crew.joined && crew.memberCount >= crew.capacity)} onClick={() => void toggleCrew(crew.id)}>
                        {changingId === crew.id ? '처리 중…' : crew.joined ? '크루 나가기' : crew.memberCount >= crew.capacity ? '모집 마감' : '크루 참여'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              <button type="button" aria-label="다음 크루" className="crew-carousel-arrow is-right" disabled={slide >= pages - 1} onClick={() => setSlide((current) => Math.min(pages - 1, current + 1))}><ChevronRight size={20} /></button>
            </div>
            {crews.length === 0 && <div className="crew-placeholder"><Users size={28} /><p>조건에 맞는 크루가 없습니다.</p></div>}
          </section>
        </section>
      </div>

      <CreateCrewModal open={isCreateOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}
