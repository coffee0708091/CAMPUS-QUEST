import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { campusQueryKey, campusQueryRoot, useApp } from '../contexts/AppContext';
import { useAuth } from '../contexts/AuthContext';
import {
  createCrew,
  createGoal,
  createManualExperience,
  getAchievementProgress,
  getUserProgress,
  listArchiveExperiences,
  listCrewRankings,
  listCrews,
  listGoals,
  listPersonalRankings,
  publishExperience as publishExperienceApi,
  toggleCrewMembership,
  toggleGoalItem,
  trashExperience,
  updateExperience,
  withdrawExperience as withdrawExperienceApi,
} from '../services/api';
import { achievementBadgesFromServer } from '../services/achievementPresentation';
import type {
  Crew,
  ExperienceCard,
  Goal,
  UserProgress,
} from '../types';

function useCampusQuery<T>(resource: string, queryFn: () => Promise<T>) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  return useQuery({
    queryKey: campusQueryKey(userId, resource),
    queryFn,
    enabled: Boolean(userId),
  });
}

export function useExperiencesQuery() {
  return useCampusQuery('experiences', listArchiveExperiences);
}

export function useCrewsQuery() {
  return useCampusQuery('crews', listCrews);
}

export function useGoalsQuery() {
  return useCampusQuery('goals', listGoals);
}

export function useUserProgressQuery() {
  return useCampusQuery<UserProgress | null>('progress', getUserProgress);
}

export function useAchievementsQuery() {
  return useCampusQuery('achievements', async () =>
    achievementBadgesFromServer(await getAchievementProgress()));
}

export function usePersonalRankingsQuery() {
  return useCampusQuery('personal-rankings', listPersonalRankings);
}

export function useCrewRankingsQuery() {
  return useCampusQuery('crew-rankings', listCrewRankings);
}

function useInvalidateCampusData() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? null;
  return async () => {
    if (!userId) return;
    await queryClient.invalidateQueries({
      queryKey: campusQueryRoot(userId),
      refetchType: 'all',
    });
  };
}

export function useExperienceMutations() {
  const invalidate = useInvalidateCampusData();
  const { reportDataError } = useApp();
  const add = useMutation({ mutationFn: createManualExperience, onSuccess: invalidate });
  const update = useMutation({ mutationFn: updateExperience, onSuccess: invalidate });
  const remove = useMutation({ mutationFn: trashExperience, onSuccess: invalidate });
  const publish = useMutation({ mutationFn: publishExperienceApi, onSuccess: invalidate });
  const withdraw = useMutation({ mutationFn: withdrawExperienceApi, onSuccess: invalidate });

  const run = async <T,>(operation: () => Promise<T>) => {
    reportDataError();
    try {
      return await operation();
    } catch (error) {
      reportDataError(error);
      throw error;
    }
  };

  return {
    addExperience: (card: Omit<ExperienceCard, 'id' | 'createdAt'>) =>
      run(() => add.mutateAsync(card)),
    updateExperience: (card: ExperienceCard) => run(() => update.mutateAsync(card)),
    removeExperience: (card: ExperienceCard) => run(() => remove.mutateAsync(card)),
    publishExperience: (card: ExperienceCard, acknowledgeSensitive: boolean) =>
      run(() => publish.mutateAsync({ card, acknowledgeSensitive })),
    withdrawExperience: (card: ExperienceCard) => run(() => withdraw.mutateAsync(card)),
  };
}

export function useCrewMutations() {
  const invalidate = useInvalidateCampusData();
  const { reportDataError } = useApp();
  const add = useMutation({ mutationFn: createCrew, onSuccess: invalidate });
  const toggle = useMutation({ mutationFn: toggleCrewMembership, onSuccess: invalidate });
  const run = async <T,>(operation: () => Promise<T>) => {
    reportDataError();
    try {
      return await operation();
    } catch (error) {
      reportDataError(error);
      throw error;
    }
  };

  return {
    addCrew: (crew: Omit<Crew, 'id' | 'memberCount' | 'rank' | 'activityScore' | 'joined'>) =>
      run(() => add.mutateAsync(crew)),
    toggleCrewJoin: (id: string) => run(() => toggle.mutateAsync(id)),
  };
}

export function useGoalMutations() {
  const invalidate = useInvalidateCampusData();
  const { reportDataError } = useApp();
  const add = useMutation({ mutationFn: createGoal, onSuccess: invalidate });
  const toggle = useMutation({
    mutationFn: ({ goalId, itemId }: { goalId: string; itemId: string }) =>
      toggleGoalItem(goalId, itemId),
    onSuccess: invalidate,
  });
  const run = async <T,>(operation: () => Promise<T>) => {
    reportDataError();
    try {
      return await operation();
    } catch (error) {
      reportDataError(error);
      throw error;
    }
  };

  return {
    addGoal: (goal: Omit<Goal, 'id' | 'progress'>) => run(() => add.mutateAsync(goal)),
    toggleGoalItem: (goalId: string, itemId: string) =>
      run(() => toggle.mutateAsync({ goalId, itemId })),
  };
}
