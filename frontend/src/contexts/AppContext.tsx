import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { defaultState } from '../data/mockData';
import { buildAchievements, getTier } from '../services/achievementEngine';
import { analyzeExperience as analyzeWithAi, createCrew, createExperience, createGoal, editExperience, loadAppState, saveProfile, toggleCrew, toggleGoal, trashExperience } from '../services/backend';
import { isSupabaseConfigured, supabase } from '../services/supabase';
import type { AppState, Crew, ExperienceCard, Goal, PageId, UserProfile } from '../types';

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
  refreshState: () => Promise<void>;
  analyzeExperience: (sourceText: string, file?: File) => Promise<void>;
  updateProfile: (profile: UserProfile) => Promise<void>;
  addExperience: (card: Omit<ExperienceCard, 'id' | 'createdAt'>) => Promise<void>;
  updateExperience: (card: ExperienceCard) => Promise<void>;
  removeExperience: (id: string) => Promise<void>;
  addCrew: (crew: Omit<Crew, 'id' | 'rank' | 'activityScore' | 'joined'>) => Promise<void>;
  toggleCrewJoin: (id: string) => Promise<void>;
  addGoal: (goal: Omit<Goal, 'id' | 'progress'>) => Promise<void>;
  toggleGoalItem: (goalId: string, itemId: string) => Promise<void>;
  resetDemo: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);
const ONBOARDING_KEY = 'cq-onboarding-completed-v1';

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(defaultState);
  const [currentPage, setCurrentPage] = useState<PageId>('login');
  const [searchTerm, setSearchTerm] = useState('');
  const [isExperienceModalOpen, setExperienceModalOpen] = useState(false);
  const [isOnboardingOpen, setOnboardingOpenState] = useState(() => window.localStorage.getItem(ONBOARDING_KEY) !== 'true');

  const refreshState = async () => setState(await loadAppState());

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        setCurrentPage('home');
        refreshState().catch(console.error);
      }
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        setState(defaultState);
        setCurrentPage('login');
      } else if (event === 'SIGNED_IN') {
        setCurrentPage('home');
        window.setTimeout(() => refreshState().catch(console.error), 0);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const achievements = useMemo(() => buildAchievements(state.experiences), [state.experiences]);
  const tier = useMemo(() => getTier(state.experiences), [state.experiences]);

  const setOnboardingOpen = (open: boolean) => {
    setOnboardingOpenState(open);
    if (!open) window.localStorage.setItem(ONBOARDING_KEY, 'true');
  };

  const updateProfile = async (profile: UserProfile) => {
    await saveProfile(profile);
    setState((previous) => ({ ...previous, profile }));
  };
  const addExperience = async (card: Omit<ExperienceCard, 'id' | 'createdAt'>) => { await createExperience(card); await refreshState(); };
  const analyzeExperience = async (sourceText: string, file?: File) => { await analyzeWithAi(sourceText, file); await refreshState(); };
  const updateExperience = async (card: ExperienceCard) => { await editExperience(card); await refreshState(); };
  const removeExperience = async (id: string) => { await trashExperience(id); await refreshState(); };
  const addCrew = async (crew: Omit<Crew, 'id' | 'rank' | 'activityScore' | 'joined'>) => { await createCrew(crew); await refreshState(); };
  const toggleCrewJoin = async (id: string) => { await toggleCrew(id); await refreshState(); };
  const addGoal = async (goal: Omit<Goal, 'id' | 'progress'>) => { await createGoal(goal); await refreshState(); };
  const toggleGoalItem = async (goalId: string, itemId: string) => { await toggleGoal(goalId, itemId); await refreshState(); };
  const resetDemo = () => { setState(defaultState); window.localStorage.removeItem(ONBOARDING_KEY); setOnboardingOpenState(true); };

  const value: AppContextValue = {
    state, currentPage, setCurrentPage, searchTerm, setSearchTerm, isExperienceModalOpen,
    setExperienceModalOpen, isOnboardingOpen, setOnboardingOpen, achievements, tier, refreshState, analyzeExperience,
    updateProfile, addExperience, updateExperience, removeExperience, addCrew, toggleCrewJoin,
    addGoal, toggleGoalItem, resetDemo,
  };
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp은 AppProvider 안에서 사용해야 합니다.');
  return context;
}
