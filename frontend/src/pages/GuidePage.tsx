import { ArrowRight, Compass, Plus, Sparkles, Target } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../components/common/Button';
import { CreateGoalModal } from '../components/guide/CreateGoalModal';
import { GoalPlanner } from '../components/guide/GoalPlanner';
import { useApp } from '../contexts/AppContext';
import { suggestActivities } from '../services/recommendationEngine';

export function GuidePage() {
  const { state, setExperienceModalOpen } = useApp();
  const [isGoalOpen, setGoalOpen] = useState(false);
  const suggestions = suggestActivities(state.experiences);

  return (
    <div className="page-stack">
      <section className="guide-hero">
        <div className="guide-hero__icon"><Compass size={34} /></div>
        <div>
          <span className="eyebrow">나의 경험에서 다음 행동으로</span>
          <h2>목표를 세우면 CQ가 실행 목록을 구조화합니다.</h2>
          <p>
            초기에는 AI가 필수·선택 리스트를 제안하고, 이후에는 비슷한 목표를 달성한 사용자 데이터와
            기존 경험 카드를 함께 활용합니다.
          </p>
        </div>
        <Button icon={<Plus size={17} />} onClick={() => setGoalOpen(true)}>새 목표 설정</Button>
      </section>

      <section className="guide-layout">
        <div className="guide-layout__main">
          <div className="section-heading section-heading--with-action">
            <div>
              <h2>진행 중인 목표</h2>
              <span>{state.goals.length}개</span>
            </div>
          </div>
          <div className="goal-list">
            {state.goals.map((goal) => <GoalPlanner key={goal.id} goal={goal} />)}
          </div>
        </div>

        <aside className="guide-sidebar">
          <section className="guide-side-card">
            <div className="guide-side-card__title">
              <Sparkles size={18} />
              <h3>지금 추천하는 작은 활동</h3>
            </div>
            <div className="guide-suggestion-list">
              {suggestions.map((item, index) => (
                <article key={item.title}>
                  <span>{index + 1}</span>
                  <div>
                    <strong>{item.title}</strong>
                    <small>{item.reason}</small>
                  </div>
                  <ArrowRight size={16} />
                </article>
              ))}
            </div>
          </section>

          <section className="guide-side-card guide-side-card--accent">
            <Target size={22} />
            <h3>추천 정확도를 높이는 방법</h3>
            <p>결과뿐 아니라 과정, 맡은 역할, 어려웠던 점을 함께 기록하면 다음 가이드가 더 구체적이 됩니다.</p>
            <button onClick={() => setExperienceModalOpen(true)}>경험 카드 추가하기</button>
          </section>
        </aside>
      </section>

      <CreateGoalModal open={isGoalOpen} onClose={() => setGoalOpen(false)} />
    </div>
  );
}
