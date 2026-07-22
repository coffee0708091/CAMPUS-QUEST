import { Crown, Lightbulb, Plus, Sparkles, Trophy, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '../components/common/Button';
import { CreateCrewModal } from '../components/crew/CreateCrewModal';
import { CrewCard } from '../components/crew/CrewCard';
import { useApp } from '../contexts/AppContext';
import { suggestActivities } from '../services/recommendationEngine';

export function CrewPage() {
  const { state, searchTerm } = useApp();
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [scope, setScope] = useState<'all' | 'joined'>('all');
  const suggestions = suggestActivities(state.experiences);

  const crews = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return state.crews.filter((crew) => {
      const scopeMatch = scope === 'all' || crew.joined;
      const searchMatch =
        !query ||
        crew.name.toLowerCase().includes(query) ||
        crew.description.toLowerCase().includes(query) ||
        crew.tags.some((tag) => tag.toLowerCase().includes(query));
      return scopeMatch && searchMatch;
    });
  }, [scope, searchTerm, state.crews]);

  return (
    <div className="page-stack page-stack--crew">
      <section className="crew-hero">
        <div>
          <span className="eyebrow"><Users size={15} /> 함께 만드는 경험</span>
          <h2>혼자 시작하기 어려운 활동은<br />CREW와 함께 완주해보세요.</h2>
          <p>크루의 작은 활동도 개인 경험 카드와 크루 업적으로 동시에 연결됩니다.</p>
          <Button icon={<Plus size={17} />} onClick={() => setCreateOpen(true)}>
            새 CREW 만들기
          </Button>
        </div>
        <div className="crew-hero__ranking">
          <Crown size={28} />
          <span>이번 주 크루 랭크</span>
          <strong>나의 최고 순위 3위</strong>
          <div>
            <span><Trophy size={15} /> 활동 점수</span>
            <b>82 P</b>
          </div>
        </div>
      </section>

      <section className="suggestion-panel">
        <div className="section-heading section-heading--compact">
          <div>
            <h2><Lightbulb size={19} /> 크루 활동 제안</h2>
          </div>
          <p>현재 경험 카드에서 상대적으로 부족한 영역을 보완하는 활동입니다.</p>
        </div>
        <div className="suggestion-grid">
          {suggestions.map((item) => (
            <article key={item.title}>
              <span className={`category-pill category-pill--${item.category}`}>{item.category.toUpperCase()}</span>
              <h3>{item.title}</h3>
              <p>{item.reason}</p>
              <footer>
                <span><Sparkles size={14} /> 추천 난이도</span>
                <strong>{item.effort}</strong>
              </footer>
            </article>
          ))}
        </div>
      </section>

      <section className="content-section">
        <div className="section-heading section-heading--with-action">
          <div>
            <h2>CREW 둘러보기</h2>
            <span>{crews.length}개</span>
          </div>
          <div className="segmented-control">
            <button className={scope === 'all' ? 'is-active' : ''} onClick={() => setScope('all')}>전체</button>
            <button className={scope === 'joined' ? 'is-active' : ''} onClick={() => setScope('joined')}>참여 중</button>
          </div>
        </div>
        <div className="crew-grid">
          {crews.map((crew) => <CrewCard key={crew.id} crew={crew} />)}
        </div>
      </section>

      <CreateCrewModal open={isCreateOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}
