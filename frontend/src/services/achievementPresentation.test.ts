import { describe, expect, it } from 'vitest';
import type { AchievementProgressRecord } from '../types';
import {
  ACHIEVEMENT_SURFACES,
  achievementBadgesFromServer,
  achievementCountsBySurface,
} from './achievementPresentation';

const serverRows: AchievementProgressRecord[] = [
  {
    achievement_id: 'first_record',
    name: '첫 기록자',
    description: '첫 경험을 기록했어요.',
    icon: '✦',
    category: 'balance',
    progress_value: 1,
    target_count: 1,
    current_tier: 'bronze',
    next_target: null,
    first_unlocked_at: '2026-08-16T00:00:00.000Z',
  },
  {
    achievement_id: 'open_sharer',
    name: 'OPEN SHARER',
    description: '경험을 공개했어요.',
    icon: '↗',
    category: 'community',
    progress_value: 0,
    target_count: 1,
    current_tier: null,
    next_target: 1,
    first_unlocked_at: null,
  },
];

describe('server achievement presentation', () => {
  it('uses the server unlock timestamp instead of recalculating achievements', () => {
    const badges = achievementBadgesFromServer(serverRows);
    expect(badges.map(({ id, unlocked, progress, total }) => ({ id, unlocked, progress, total })))
      .toEqual([
        { id: 'first_record', unlocked: true, progress: 1, total: 1 },
        { id: 'open_sharer', unlocked: false, progress: 0, total: 1 },
      ]);
  });

  it('reports the same unlocked count on home, achievements, profile, and ranking', () => {
    const counts = achievementCountsBySurface(achievementBadgesFromServer(serverRows));
    expect(new Set(ACHIEVEMENT_SURFACES.map((surface) => counts[surface])).size).toBe(1);
    expect(counts).toEqual({ home: 1, achievements: 1, profile: 1, ranking: 1 });
  });
});
