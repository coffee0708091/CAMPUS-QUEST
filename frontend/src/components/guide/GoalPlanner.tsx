import { CalendarDays, CheckCircle2, Circle, Sparkles } from 'lucide-react';
import { useGoalMutations } from '../../hooks/useCampusData';
import type { Goal } from '../../types';
import { ProgressBar } from '../common/ProgressBar';

export function GoalPlanner({ goal }: { goal: Goal }) {
  const { toggleGoalItem } = useGoalMutations();

  const renderItem = (item: Goal['required'][number]) => (
    <button
      type="button"
      key={item.id}
      className={`checklist-item ${item.done ? 'is-done' : ''}`}
      aria-pressed={item.done}
      onClick={() => void toggleGoalItem(goal.id, item.id).catch(() => undefined)}
    >
      {item.done ? <CheckCircle2 size={20} /> : <Circle size={20} />}
      <span>{item.label}</span>
      {item.source === 'ai' && (
        <small>
          <Sparkles size={12} /> 제안 항목
        </small>
      )}
    </button>
  );

  return (
    <article className="goal-planner">
      <header className="goal-planner__header">
        <div>
          <span className={`category-pill category-pill--${goal.category}`}>{goal.category.toUpperCase()}</span>
          <h3>{goal.title}</h3>
        </div>
        <span className="goal-planner__date">
          <CalendarDays size={16} /> {goal.targetDate.replaceAll('-', '.')}
        </span>
      </header>
      <ProgressBar value={goal.progress} label="전체 진행률" tone="purple" />
      <section>
        <h4>필수 리스트</h4>
        <div className="checklist">{goal.required.map(renderItem)}</div>
      </section>
      <section>
        <h4>선택 리스트</h4>
        <div className="checklist">{goal.optional.map(renderItem)}</div>
      </section>
    </article>
  );
}
