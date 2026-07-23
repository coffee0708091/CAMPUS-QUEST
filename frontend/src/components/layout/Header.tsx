import { Bell, Plus, Search } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { Button } from '../common/Button';

const pageLabels = {
  login: ['로그인', 'CAMPUS QUEST에 다시 오신 것을 환영합니다.'],
  signup: ['회원가입', 'CAMPUS QUEST를 시작합니다.'],
  home: ['오늘의 CQ', '오늘의 작은 경험이 내일의 업적이 됩니다.'],
  archive: ['Archive', '공부와 놀이를 가리지 않고 경험을 기록하세요.'],
  crew: ['CREW', '함께할수록 더 오래 기억되는 경험을 만들어보세요.'],
  achievements: ['Achievement', '나의 대학생활이 트로피와 배지로 쌓이는 공간'],
  ranking: ['Rank', '함께 쌓은 경험과 성장 기록을 확인합니다.'],
  guide: ['PATHWAYS', '경험 기록을 바탕으로 다음 행동을 구체화합니다.'],
  settings: ['Profile', '추천과 업적 계산에 사용할 기본 정보를 관리합니다.'],
} as const;

export function Header() {
  const {
    currentPage,
    searchTerm,
    setSearchTerm,
    setExperienceModalOpen,
  } = useApp();
  const [title, subtitle] = pageLabels[currentPage];

  return (
    <header className="top-header">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>

      <div className="top-header__actions">
        <label className="search-box">
          <Search size={17} />
          <input
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="경험 검색"
            aria-label="경험 검색"
          />
        </label>
        <button className="icon-button notification-button" aria-label="알림">
          <Bell size={19} />
          <span>3</span>
        </button>
        <Button
          size="sm"
          icon={<Plus size={17} />}
          onClick={() => setExperienceModalOpen(true)}
        >
          경험 기록
        </Button>
      </div>
    </header>
  );
}
