import type { ActivityCategory } from '../../types';

const labels: Record<ActivityCategory, string> = {
  study: 'STUDY',
  play: 'PLAY',
  community: 'CREW',
  project: 'PROJECT',
  career: 'CAREER',
};

export function CategoryPill({ category }: { category: ActivityCategory }) {
  return (
    <span className={`category-pill category-pill--${category}`}>
      {labels[category]}
    </span>
  );
}
