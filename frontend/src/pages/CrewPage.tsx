import {
  Check,
  ChevronDown,
  Globe2,
  LockKeyhole,
  MessageCircle,
  MoreVertical,
  Plus,
  Search,
  Send,
  UserPlus,
  Users,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { CreateCrewModal } from '../components/crew/CreateCrewModal';
import { useApp } from '../contexts/AppContext';
import { suggestActivities } from '../services/recommendationEngine';
import type { Crew } from '../types';
import './crew-figma.css';

type CrewTab = 'friends' | 'crews' | 'messages';
type CrewFilter = 'all' | 'study' | 'play' | 'public' | 'recruiting' | 'joined';
type SortMode = 'latest' | 'activity' | 'rank';

const discoverCrew: Crew = {
  id: 'discover-food',
  name: '맛집 탐방단',
  description: '학교 주변의 숨은 맛집을 찾고 솔직한 리뷰를 남겨요.',
  visibility: 'public',
  memberCount: 9,
  capacity: 12,
  rank: 8,
  activityScore: 64,
  tags: ['맛집', '리뷰', '번개'],
  nextActivity: '금요일 18:00 · 정문 앞 맛집 탐방',
  joined: false,
};

const friends = [
  { id: 'friend-1', name: '하이린', major: '소프트웨어학과 2학년', note: '오늘 DP 관련 문제 같이 풀어볼까요?', tone: 'blue' },
  { id: 'friend-2', name: '지민', major: '컴퓨터공학과 3학년', note: '어제 과제 뭐가 제일 어려웠어?', tone: 'orange' },
  { id: 'friend-3', name: '승현', major: '데이터사이언스학과 2학년', note: '좋은 자료 공유해줘서 고마워!', tone: 'teal' },
  { id: 'friend-4', name: '민지', major: '산업디자인학과 1학년', note: '점심 식사 후 산책 같이 할래?', tone: 'violet' },
];

const threads = [
  { id: 'thread-1', name: '알고리즘 마스터즈 🔥', kind: '크루', preview: 'BOJ 11049 정렬 코드를 순서 확인...', time: '오후 8:05', unread: 2 },
  { id: 'thread-2', name: '하이린', kind: '친구', preview: '오늘 DP 관련 문제 같이 풀어볼까요?', time: '오후 8:01', unread: 0 },
  { id: 'thread-3', name: '서비스 기획 스터디', kind: '크루', preview: '이번 주 발표 자료 업로드했어요.', time: '오후 7:42', unread: 1 },
  { id: 'thread-4', name: 'UX/UI 디자인 크루', kind: '크루', preview: '피드백 반영 완료!', time: '오후 6:18', unread: 0 },
];

const initialMessages = [
  { id: 'message-1', mine: false, author: '하이린', body: '오늘 DP 관련 문제 4유형 같이 풀어볼까요?', time: '오후 8:01' },
  { id: 'message-2', mine: true, author: '나', body: '좋아요! 이번 문제로 시작할까요?', time: '오후 8:02' },
  { id: 'message-3', mine: false, author: '채린', body: 'BOJ 11049 행렬 곱셈 순서 추천합니다.', time: '오후 8:03' },
  { id: 'message-4', mine: true, author: '나', body: '좋습니다! 제가 먼저 링크 공유할게요.', time: '오후 8:04' },
];

function getCrewCategory(crew: Crew): 'study' | 'play' {
  const searchable = `${crew.name} ${crew.tags.join(' ')}`.toLowerCase();
  return /(개발|기획|프로젝트|스터디|study|ai|코딩|자료구조|논문)/.test(searchable)
    ? 'study'
    : 'play';
}

export function CrewPage() {
  const { state, toggleCrewJoin, addCrew } = useApp();
  const [activeTab, setActiveTab] = useState<CrewTab>('crews');
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [filter, setFilter] = useState<CrewFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('latest');
  const [crewQuery, setCrewQuery] = useState('');
  const [selectedThread, setSelectedThread] = useState(threads[0].id);
  const [messages, setMessages] = useState(initialMessages);
  const [messageDraft, setMessageDraft] = useState('');
  const suggestions = suggestActivities(state.experiences);

  const allCrews = useMemo(() => {
    const hasDiscoverCrew = state.crews.some((crew) => crew.name === discoverCrew.name);
    return hasDiscoverCrew ? state.crews : [...state.crews, discoverCrew];
  }, [state.crews]);

  const crews = useMemo(() => {
    const query = crewQuery.trim().toLowerCase();
    const filtered = allCrews.filter((crew) => {
      const category = getCrewCategory(crew);
      const searchMatch =
        !query ||
        crew.name.toLowerCase().includes(query) ||
        crew.description.toLowerCase().includes(query) ||
        crew.tags.some((tag) => tag.toLowerCase().includes(query));
      const filterMatch =
        filter === 'all' ||
        filter === category ||
        (filter === 'public' && crew.visibility === 'public') ||
        (filter === 'recruiting' && crew.memberCount < crew.capacity) ||
        (filter === 'joined' && crew.joined);
      return searchMatch && filterMatch;
    });

    return [...filtered].sort((a, b) => {
      if (sortMode === 'activity') return b.activityScore - a.activityScore;
      if (sortMode === 'rank') return a.rank - b.rank;
      return allCrews.indexOf(a) - allCrews.indexOf(b);
    });
  }, [allCrews, crewQuery, filter, sortMode]);

  const joinedCount = state.crews.filter((crew) => crew.joined).length;
  const ongoingGoals = state.goals.filter((goal) => goal.progress < 100).length;
  const activeThread = threads.find((thread) => thread.id === selectedThread) ?? threads[0];

  const handleCrewToggle = (crew: Crew) => {
    if (crew.id !== discoverCrew.id) {
      toggleCrewJoin(crew.id);
      return;
    }

    addCrew({
      name: crew.name,
      description: crew.description,
      visibility: crew.visibility,
      memberCount: crew.memberCount + 1,
      capacity: crew.capacity,
      tags: crew.tags,
      nextActivity: crew.nextActivity,
    });
  };

  const sendMessage = (event: FormEvent) => {
    event.preventDefault();
    const body = messageDraft.trim();
    if (!body) return;
    setMessages((current) => [
      ...current,
      { id: `message-${crypto.randomUUID()}`, mine: true, author: '나', body, time: '방금' },
    ]);
    setMessageDraft('');
  };

  return (
    <div className="crew-figma">
      <header className="crew-figma__intro">
        <h1>Crew</h1>
        <p>관심사를 공유하는 친구들과 함께하세요.</p>
      </header>

      <div className={`crew-tabs-shell crew-tabs-shell--${activeTab}`}>
        <nav className="crew-subnav" aria-label="CREW 하위 메뉴" role="tablist">
          {([
            ['friends', '친구'],
            ['crews', '크루'],
            ['messages', '메시지'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              id={`crew-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              aria-controls={`crew-panel-${id}`}
              className={activeTab === id ? 'is-active' : ''}
              onClick={() => setActiveTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>

        {activeTab === 'crews' && (
        <section className="crew-tab-panel" id="crew-panel-crews" role="tabpanel" aria-labelledby="crew-tab-crews">
          <div className="crew-discover-header">
            <div>
              <h2>새로운 크루를 만나보세요</h2>
              <p>관심사가 맞는 친구들과 함께 배우고 경험을 나눠요.</p>
            </div>
            <button type="button" className="crew-create-button" onClick={() => setCreateOpen(true)}>
              <Plus size={18} /> 크루 만들기
            </button>
          </div>

          <div className="my-crew-summary" aria-label="내 CREW 요약">
            <div className="my-crew-summary__intro">
              <strong>내 CREW 요약</strong>
              <span>활동 현황을 빠르게 확인해요</span>
            </div>
            <div><strong>{joinedCount}</strong><span>가입 크루</span></div>
            <div><strong>{ongoingGoals}</strong><span>진행 미션</span></div>
            <div><strong>{state.experiences.length}</strong><span>새 소식</span></div>
            <div><strong>{state.crews.reduce((sum, crew) => sum + (crew.joined ? 1 : 0), 0) * 4}회</strong><span>이번 주 활동</span></div>
          </div>

          <div className="crew-toolbar">
            <label className="crew-search">
              <Search size={17} />
              <input
                value={crewQuery}
                onChange={(event) => setCrewQuery(event.target.value)}
                placeholder="크루 이름, 관심사 검색"
              />
            </label>
            <div className="crew-filter-list" aria-label="크루 필터">
              {([
                ['all', '전체'],
                ['study', 'STUDY'],
                ['play', 'PLAY'],
                ['public', '공개'],
                ['recruiting', '모집 중'],
                ['joined', '참여 중'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`${filter === id ? 'is-active' : ''} crew-filter--${id}`}
                  onClick={() => setFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="crew-sort">
              <span className="sr-only">정렬</span>
              <select value={sortMode} onChange={(event) => setSortMode(event.target.value as SortMode)}>
                <option value="latest">최신순</option>
                <option value="activity">활동순</option>
                <option value="rank">랭킹순</option>
              </select>
              <ChevronDown size={15} aria-hidden="true" />
            </label>
          </div>

          <div className="crew-figma-grid">
            {crews.map((crew) => {
              const category = getCrewCategory(crew);
              return (
                <article key={crew.id} className={`crew-figma-card crew-figma-card--${category}`}>
                  <div className="crew-figma-card__heading">
                    <span className="crew-figma-card__symbol">{category === 'study' ? 'S' : 'P'}</span>
                    <div>
                      <h3>{crew.name}</h3>
                      <div className="crew-figma-card__badges">
                        <span>{category.toUpperCase()}</span>
                        <span className="crew-figma-card__privacy">
                          {crew.visibility === 'public' ? <Globe2 size={11} /> : <LockKeyhole size={11} />}
                          {crew.visibility === 'public' ? '공개' : '비공개'}
                        </span>
                      </div>
                    </div>
                    <span className="crew-figma-card__members">{crew.memberCount} / {crew.capacity}명</span>
                  </div>
                  <p>{crew.description}</p>
                  <div className="crew-figma-card__footer">
                    <div className="crew-figma-card__tags">
                      {crew.tags.slice(0, 3).map((tag) => <span key={tag}>#{tag}</span>)}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCrewToggle(crew)}
                      disabled={!crew.joined && crew.memberCount >= crew.capacity}
                      title={crew.nextActivity}
                    >
                      {crew.joined ? <><Check size={13} /> 참여 중</> : <><Plus size={13} /> 참여</>}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {crews.length === 0 && <p className="crew-empty">조건에 맞는 크루가 없습니다.</p>}
          <p className="crew-result-note">모집 중인 크루 {crews.filter((crew) => crew.memberCount < crew.capacity).length}개 · 관심사에 맞는 크루를 찾아보세요.</p>

          <details className="crew-suggestions">
            <summary>내 경험을 바탕으로 한 크루 활동 추천</summary>
            <div>
              {suggestions.map((item) => (
                <article key={item.title}>
                  <span>{item.category.toUpperCase()}</span>
                  <strong>{item.title}</strong>
                  <p>{item.reason}</p>
                </article>
              ))}
            </div>
          </details>
        </section>
      )}

        {activeTab === 'friends' && (
        <section className="crew-tab-panel friends-panel" id="crew-panel-friends" role="tabpanel" aria-labelledby="crew-tab-friends">
          <div className="friends-panel__header">
            <div><h2>함께 성장하는 친구</h2><p>친구의 최근 활동을 확인하고 바로 대화를 시작해보세요.</p></div>
            <button type="button"><UserPlus size={17} /> 친구 추가</button>
          </div>
          <div className="friends-grid">
            {friends.map((friend) => (
              <article key={friend.id}>
                <span className={`friend-avatar friend-avatar--${friend.tone}`}>{friend.name.slice(0, 1)}</span>
                <div><h3>{friend.name}</h3><span>{friend.major}</span><p>{friend.note}</p></div>
                <button
                  type="button"
                  aria-label={`${friend.name}에게 메시지 보내기`}
                  onClick={() => setActiveTab('messages')}
                >
                  <MessageCircle size={18} />
                </button>
              </article>
            ))}
          </div>
        </section>
      )}

        {activeTab === 'messages' && (
        <section className="crew-tab-panel messages-panel" id="crew-panel-messages" role="tabpanel" aria-labelledby="crew-tab-messages">
          <aside className="message-thread-list">
            <label><Search size={16} /><input placeholder="크루, 친구 이름 검색" /></label>
            {threads.map((thread) => (
              <button
                key={thread.id}
                type="button"
                className={selectedThread === thread.id ? 'is-active' : ''}
                onClick={() => setSelectedThread(thread.id)}
              >
                <span className="message-thread-avatar">{thread.kind === '크루' ? '</>' : thread.name.slice(0, 1)}</span>
                <span><strong><small>{thread.kind}</small>{thread.name}</strong><em>{thread.preview}</em></span>
                <time>{thread.time}</time>
                {thread.unread > 0 && <b>{thread.unread}</b>}
              </button>
            ))}
          </aside>

          <div className="message-conversation">
            <header>
              <span className="message-thread-avatar">{'</>'}</span>
              <div><small>{activeThread.kind}</small><h2>{activeThread.name}</h2><p>멤버 24명 · 컴퓨터공학과 · 매주 화·금 20:00</p></div>
              <button type="button" aria-label="대화 옵션"><MoreVertical size={18} /></button>
            </header>
            <div className="message-goal"><span>📌 이번 주 목표</span><strong>DP 관련문제 6개를 마스터하기</strong></div>
            <div className="message-history" aria-live="polite">
              <time>5월 13일 (화)</time>
              {messages.map((message) => (
                <div key={message.id} className={message.mine ? 'is-mine' : ''}>
                  {!message.mine && <span className="chat-avatar">{message.author.slice(0, 1)}</span>}
                  <span><small>{message.author}</small><p>{message.body}</p><time>{message.time}</time></span>
                </div>
              ))}
            </div>
            <form onSubmit={sendMessage}>
              <input value={messageDraft} onChange={(event) => setMessageDraft(event.target.value)} placeholder="메시지 입력" aria-label="메시지 입력" />
              <button type="submit" aria-label="메시지 보내기"><Send size={18} /></button>
            </form>
          </div>
        </section>
        )}
      </div>

      <CreateCrewModal open={isCreateOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}
