import type {
  AchievementBadge,
  AchievementProgressRecord,
} from '../types';

export const ACHIEVEMENT_SURFACES = [
  'home',
  'achievements',
  'profile',
  'ranking',
] as const;

export type AchievementSurface = typeof ACHIEVEMENT_SURFACES[number];

export function achievementBadgesFromServer(
  rows: AchievementProgressRecord[],
): AchievementBadge[] {
  return rows.map((row) => ({
    id: row.achievement_id,
    title: row.name,
    description: row.description,
    category: row.category,
    requirementLabel: `${row.target_count}회 달성`,
    progress: row.progress_value,
    total: row.target_count,
    tier: row.current_tier ?? 'bronze',
    unlocked: row.first_unlocked_at !== null,
    icon: row.icon,
    earnedAt: row.first_unlocked_at ?? undefined,
  }));
}

export function unlockedAchievementCount(badges: AchievementBadge[]) {
  return badges.filter((badge) => badge.unlocked).length;
}

export function achievementCountsBySurface(badges: AchievementBadge[]) {
  const count = unlockedAchievementCount(badges);
  return Object.fromEntries(
    ACHIEVEMENT_SURFACES.map((surface) => [surface, count]),
  ) as Record<AchievementSurface, number>;
}
