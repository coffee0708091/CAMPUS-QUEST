import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { defaultState } from '../data/mockData';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { buildAchievements, getTier } from '../services/achievementEngine';
import type {
  AppState,
  Crew,
  ExperienceCard,
  Goal,
  PageId,
  UserProfile,
} from '../types';

interface AppContextValue {
  state: AppState;
  currentPage: PageId;
  setCurrentPage: (page: PageId) => void;
  searchTerm: string;
  setSearchTerm: (value: string) => void;
  isExperienceModalOpen: boolean;
  setExperienceModalOpen: (open: boolean) => void;
  isOnboardingOpen: boolean;
  setOnboardingOpen: (open: boolean) => void;
  achievements: ReturnType<typeof buildAchievements>;
  tier: ReturnType<typeof getTier>;
  updateProfile: (profile: UserProfile) => void;
  addExperience: (card: Omit<ExperienceCard, 'id' | 'createdAt'>) => void;
  updateExperience: (card: ExperienceCard) => void;
  removeExperience: (id: string) => void;
  addCrew: (crew: Omit<Crew, 'id' | 'rank' | 'activityScore' | 'joined'>) => void;
  toggleCrewJoin: (id: string) => void;
  addGoal: (goal: Omit<Goal, 'id' | 'progress'>) => void;
  toggleGoalItem: (goalId: string, itemId: string) => void;
  resetDemo: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const STORAGE_KEY = 'cq-platform-state-v1';
const ONBOARDING_KEY = 'cq-onboarding-completed-v1';
const SIGNUP_KEY = 'cq-signup-completed-v1';

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useLocalStorage<AppState>(STORAGE_KEY, defaultState);
  const [currentPage, setCurrentPage] = useState<PageId>(() => {
    return window.localStorage.getItem(SIGNUP_KEY) === 'true' ? 'home' : 'login';
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [isExperienceModalOpen, setExperienceModalOpen] = useState(false);
  const [isOnboardingOpen, setOnboardingOpenState] = useState(() => {
    return window.localStorage.getItem(ONBOARDING_KEY) !== 'true';
  });

  const achievements = useMemo(
    () => buildAchievements(state.experiences),
    [state.experiences],
  );
  const tier = useMemo(() => getTier(state.experiences), [state.experiences]);

  const setOnboardingOpen = (open: boolean) => {
    setOnboardingOpenState(open);
    if (!open) window.localStorage.setItem(ONBOARDING_KEY, 'true');
  };

  const updateProfile = (profile: UserProfile) => {
    setState((previous) => ({ ...previous, profile }));
  };

  const addExperience: AppContextValue['addExperience'] = (card) => {
    const experience: ExperienceCard = {
      ...card,
      id: `exp-${crypto.randomUUID()}`,
      createdAt: new Date().toISOString(),
    };

    setState((previous) => ({
      ...previous,
      experiences: [experience, ...previous.experiences],
    }));
  };

  const updateExperience = (card: ExperienceCard) => {
    setState((previous) => ({
      ...previous,
      experiences: previous.experiences.map((item) =>
        item.id === card.id ? card : item,
      ),
    }));
  };

  const removeExperience = (id: string) => {
    setState((previous) => ({
      ...previous,
      experiences: previous.experiences.filter((item) => item.id !== id),
    }));
  };

  const addCrew: AppContextValue['addCrew'] = (crew) => {
    const newCrew: Crew = {
      ...crew,
      id: `crew-${crypto.randomUUID()}`,
      rank: state.crews.length + 1,
      activityScore: 0,
      joined: true,
    };

    setState((previous) => ({
      ...previous,
      crews: [newCrew, ...previous.crews],
    }));
  };

  const toggleCrewJoin = (id: string) => {
    setState((previous) => ({
      ...previous,
      crews: previous.crews.map((crew) => {
        if (crew.id !== id) return crew;
        const joined = !crew.joined;
        return {
          ...crew,
          joined,
          memberCount: Math.max(0, crew.memberCount + (joined ? 1 : -1)),
        };
      }),
    }));
  };

  const addGoal: AppContextValue['addGoal'] = (goal) => {
    const newGoal: Goal = {
      ...goal,
      id: `goal-${crypto.randomUUID()}`,
      progress: 0,
    };

    setState((previous) => ({
      ...previous,
      goals: [newGoal, ...previous.goals],
    }));
  };

  const toggleGoalItem = (goalId: string, itemId: string) => {
    setState((previous) => ({
      ...previous,
      goals: previous.goals.map((goal) => {
        if (goal.id !== goalId) return goal;

        const toggle = (items: Goal['required']) =>
          items.map((item) =>
            item.id === itemId ? { ...item, done: !item.done } : item,
          );

        const required = toggle(goal.required);
        const optional = toggle(goal.optional);
        const allItems = [...required, ...optional];
        const progress = allItems.length
          ? Math.round(
              (allItems.filter((item) => item.done).length / allItems.length) *
                100,
            )
          : 0;

        return { ...goal, required, optional, progress };
      }),
    }));
  };

  const resetDemo = () => {
    setState(defaultState);
    window.localStorage.removeItem(ONBOARDING_KEY);
    setOnboardingOpenState(true);
    setCurrentPage('home');
  };

  const value: AppContextValue = {
    state,
    currentPage,
    setCurrentPage,
    searchTerm,
    setSearchTerm,
    isExperienceModalOpen,
    setExperienceModalOpen,
    isOnboardingOpen,
    setOnboardingOpen,
    achievements,
    tier,
    updateProfile,
    addExperience,
    updateExperience,
    removeExperience,
    addCrew,
    toggleCrewJoin,
    addGoal,
    toggleGoalItem,
    resetDemo,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp은 AppProvider 내부에서 사용해야 합니다.');
  return context;
}
