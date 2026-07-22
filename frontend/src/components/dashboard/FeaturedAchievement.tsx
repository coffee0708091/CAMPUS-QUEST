import { Award, CalendarDays, MapPin } from 'lucide-react';
import type { ExperienceCard } from '../../types';
import { CategoryPill } from '../common/CategoryPill';

export function FeaturedAchievement({ card }: { card: ExperienceCard }) {
  return (
    <article className="featured-achievement">
      <div className="featured-achievement__medal">
        <span className="featured-achievement__laurel">❧</span>
        <div className="featured-achievement__scene">
          <span>🏛️</span>
        </div>
        <div className="featured-achievement__base">
          <Award size={20} />
          <strong>{card.title}</strong>
          <small>EXPLORER</small>
        </div>
      </div>
      <div className="featured-achievement__content">
        <div className="eyebrow-row">
          <CategoryPill category={card.category} />
          <span className="featured-achievement__rank">최애 업적</span>
        </div>
        <h2>{card.title}</h2>
        <p>{card.summary}</p>
        <div className="featured-achievement__meta">
          <span>
            <MapPin size={15} /> 캠퍼스 곳곳
          </span>
          <span>
            <CalendarDays size={15} /> {card.date.replaceAll('-', '.')}
          </span>
        </div>
        <blockquote>“낯선 길을 걷다, 나만의 캠퍼스를 발견했어요.”</blockquote>
      </div>
    </article>
  );
}
