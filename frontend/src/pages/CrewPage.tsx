import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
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
import type { Crew } from '../types';
import './crew-figma.css';
import '../styles/crew-reference.css';

type CrewTab = 'friends' | 'crews' | 'messages';

const discovery: Crew[] = [
  { id: 'demo-basketball', name: '캠퍼스 농구단', description: '농구를 좋아하는 학우들과 매주 친선 경기를 열어요.', visibility: 'public', memberCount: 8, capacity: 12, rank: 4, activityScore: 76, tags: ['농구', '운동', '주말'], nextActivity: '토요일 16:00 · 체육관', joined: false },
  { id: 'demo-running', name: '세종 러닝 크루', description: '캠퍼스 주변을 함께 달리며 5KM부터 천천히 시작해요.', visibility: 'public', memberCount: 10, capacity: 16, rank: 6, activityScore: 69, tags: ['러닝', '5킬로', '아침'], nextActivity: '일요일 08:00 · 정문', joined: false },
  { id: 'demo-photo', name: '캠퍼스 사진가들', description: '학교의 계절과 순간을 사진으로 남기는 출사 크루예요.', visibility: 'public', memberCount: 6, capacity: 10, rank: 8, activityScore: 63, tags: ['사진', '산책', '카메라'], nextActivity: '금요일 18:30 · 호수', joined: false },
  { id: 'demo-band', name: '방과 후 밴드', description: '수업 후 함께 연주하고 학기말 소규모 공연을 준비해요.', visibility: 'public', memberCount: 5, capacity: 8, rank: 10, activityScore: 58, tags: ['밴드', '음악', '공연'], nextActivity: '수요일 19:00 · 연습실', joined: false },
  { id: 'demo-volunteer', name: '따뜻한 손길', description: '지역 사회와 함께하는 소규모 봉사 활동을 기획해요.', visibility: 'public', memberCount: 9, capacity: 14, rank: 12, activityScore: 55, tags: ['봉사', '지역', '함께'], nextActivity: '토요일 10:00 · 복지관', joined: false },
  { id: 'demo-hiking', name: '주말 등산대', description: '주말마다 가까운 산과 둘레길을 찾아 함께 걸어요.', visibility: 'public', memberCount: 7, capacity: 12, rank: 14, activityScore: 51, tags: ['등산', '자연', '주말'], nextActivity: '일요일 09:00 · 터미널', joined: false },
];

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

export function CrewPage() {
  const { state, toggleCrewJoin } = useApp();
  const [activeTab, setActiveTab] = useState<CrewTab>('crews');
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'all' | 'joined'>('joined');
  const [joinedDemo, setJoinedDemo] = useState<string[]>([]);
  const [slide, setSlide] = useState(0);
  const [selectedThread, setSelectedThread] = useState(threads[0].id);
  const [messages, setMessages] = useState(initialMessages);
  const [messageDraft, setMessageDraft] = useState('');

  const available = discovery.map((crew) => ({ ...crew, joined: joinedDemo.includes(crew.id) }));
  const joinedCrews = [...state.crews.filter((crew) => crew.joined), ...available.filter((crew) => crew.joined)];
  const source = scope === 'all' ? available.filter((crew) => !crew.joined) : joinedCrews;
  const filtered = useMemo(
    () => source.filter((crew) => !query || [crew.name, crew.description, ...crew.tags].some(
      (value) => value.toLowerCase().includes(query.toLowerCase()),
    )),
    [query, source],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 4));
  const crews = filtered.slice(slide * 4, slide * 4 + 4);
  const activeThread = threads.find((thread) => thread.id === selectedThread) ?? threads[0];

  const toggleCrew = (id: string) => {
    setSlide(0);
    if (id.startsWith('demo-')) {
      setJoinedDemo((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
    } else {
      toggleCrewJoin(id);
    }
  };

  const changeScope = (next: 'all' | 'joined') => {
    setScope(next);
    setSlide(0);
  };

  const openFriendMessage = (friendName: string) => {
    const friendThread = threads.find((thread) => thread.kind === '친구' && thread.name === friendName);
    if (friendThread) setSelectedThread(friendThread.id);
    setActiveTab('messages');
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
        <div className="crew-figma__intro-copy">
          <h1>Crew</h1>
          <p>관심사를 공유하는 친구들과 함께하세요.</p>
        </div>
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
          <section className="crew-tab-panel crew-main-content" id="crew-panel-crews" role="tabpanel" aria-labelledby="crew-tab-crews">
            <section className="crew-action-grid">
              <article className="crew-action-banner crew-action-banner--join">
                <div><h2>새로운 크루를 만나 보세요</h2><p>관심사가 맞는 크루를 찾아 함께 활동해보세요.</p></div>
                <button type="button" onClick={() => changeScope('all')}><Users size={15} />크루 합류하기</button>
              </article>
              <article className="crew-action-banner crew-action-banner--create">
                <div><h2>새 크루를 만들어보세요</h2><p>나만의 주제로 친구들과 새로운 활동을 시작해보세요.</p></div>
                <button type="button" onClick={() => setCreateOpen(true)}><Plus size={15} />크루 만들기</button>
              </article>
            </section>

            <section className="crew-reference-list">
              <header>
                <div><h2>{scope === 'all' ? '합류할 크루' : '내가 합류한 크루'}</h2><span>{filtered.length} CREWS · {slide + 1}/{pages}</span></div>
                <div>
                  <button type="button" className={scope === 'all' ? 'is-active' : ''} onClick={() => changeScope('all')}>ALL</button>
                  <button type="button" className={scope === 'joined' ? 'is-active' : ''} onClick={() => changeScope('joined')}>JOINED</button>
                </div>
              </header>

              <label className="crew-main-search">
                <Search size={14} />
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search crew, friends, keywords" />
              </label>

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
                          <span><CalendarDays size={13} />{crew.nextActivity}</span>
                        </div>
                        <div className="crew-member-progress"><i style={{ width: `${Math.min(100, crew.memberCount / crew.capacity * 100)}%` }} /></div>
                        <button type="button" className={crew.joined ? 'is-joined' : ''} disabled={!crew.joined && crew.memberCount >= crew.capacity} onClick={() => toggleCrew(crew.id)}>
                          {crew.joined ? '크루 나가기' : crew.memberCount >= crew.capacity ? '모집 마감' : '크루 참여'}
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
        )}

        {activeTab === 'friends' && (
          <section className="crew-tab-panel crew-main-content" id="crew-panel-friends" role="tabpanel" aria-labelledby="crew-tab-friends">
            <section className="crew-reference-list crew-main-friends">
              <header>
                <div><h2>친구 목록</h2><span>{friends.length} FRIENDS</span></div>
                <div className="crew-friend-actions"><button type="button" className="is-active"><UserPlus size={12} /> 친구 추가</button><button type="button"><Users size={12} /> 친구 관리</button></div>
              </header>
              <div className="crew-reference-grid crew-main-friend-grid">
                {friends.map((friend, index) => (
                  <article key={friend.id} className={`crew-reference-card crew-reference-card--${index}`}>
                    <div className="crew-card-cover crew-friend-cover"><span>{friend.name.slice(0, 1)}</span></div>
                    <div className="crew-card-info crew-friend-info">
                      <div className="crew-card-title"><div><h3>{friend.name}</h3><span>{friend.major}</span></div><em>FRIEND</em></div>
                      <p>{friend.note}</p>
                      <button type="button" onClick={() => openFriendMessage(friend.name)}><MessageCircle size={14} /> 메시지 보내기</button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </section>
        )}

        {activeTab === 'messages' && (
          <section className="crew-tab-panel crew-main-content" id="crew-panel-messages" role="tabpanel" aria-labelledby="crew-tab-messages">
            <section className="crew-reference-list crew-main-messages">
              <div className="messages-panel">
                <aside className="message-thread-list">
                  <label><Search size={16} /><input placeholder="크루, 친구 이름 검색" /></label>
                  {threads.map((thread) => (
                    <button key={thread.id} type="button" className={selectedThread === thread.id ? 'is-active' : ''} onClick={() => setSelectedThread(thread.id)}>
                      <span className="message-thread-avatar">{thread.kind === '크루' ? '</>' : thread.name.slice(0, 1)}</span>
                      <span><strong><small>{thread.kind}</small>{thread.name}</strong><em>{thread.preview}</em></span>
                      <span className="message-thread-meta">
                        <time>{thread.time}</time>
                        {thread.unread > 0 && <b aria-label={`읽지 않은 메시지 ${thread.unread}개`}>{thread.unread}</b>}
                      </span>
                    </button>
                  ))}
                </aside>

                <div className="message-conversation">
                  <header>
                    <span className="message-thread-avatar">{activeThread.kind === '크루' ? '</>' : activeThread.name.slice(0, 1)}</span>
                    <div>
                      <small>{activeThread.kind}</small>
                      <h2>{activeThread.name}</h2>
                      <p>{activeThread.kind === '크루' ? '멤버 24명 · 컴퓨터공학과 · 매주 화·금 20:00' : '소프트웨어학과 2학년 · 친구'}</p>
                    </div>
                    <button type="button" aria-label="대화 옵션"><MoreVertical size={18} /></button>
                  </header>
                  {activeThread.kind === '크루' && (
                    <div className="message-goal"><span>📌 이번 주 목표</span><strong>DP 관련문제 6개를 마스터하기</strong></div>
                  )}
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
              </div>
            </section>
          </section>
        )}
      </div>

      <CreateCrewModal open={isCreateOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}
