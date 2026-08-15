import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { defaultState } from '../data/initialState';
import { getTier } from '../services/achievementEngine';
import {
  createCrew as createCrewRequest,
  createGoal as createGoalRequest,
  createManualExperience,
  getAchievementProgress,
  getExperienceDetail,
  getProfile,
  getUserProgress,
  listArchiveExperiences,
  listCrews,
  listGoals,
  listPersonalRankings,
  toggleCrewMembership,
  toggleGoalItem as toggleGoalItemRequest,
  trashExperience,
  updateExperience as updateExperienceRequest,
  updateProfile as updateProfileRequest,
} from '../services/api';
import type {
  AchievementBadge,
  AppState,
  CandidateExperience,
  Crew,
  ExperienceCard,
  Goal,
  PageId,
  RankingEntry,
  UserProfile,
  UserProgress,
} from '../types';
import { useAuth } from './AuthContext';

const ACTIVE_CANDIDATE_KEY = 'cq-active-candidate-id';
const ONBOARDING_KEY = 'cq-onboarding-completed-v1';

function userStorageKey(prefix: string, userId: string) {
  return `${prefix}:${userId}`;
}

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
  achievements: AchievementBadge[];
  tier: ReturnType<typeof getTier>;
  userProgress: UserProgress | null;
  rankings: RankingEntry[];
  candidate: CandidateExperience | null;
  dataLoading: boolean;
  dataError: string;
  openCandidate: (value: CandidateExperience) => void;
  clearCandidate: () => void;
  refreshServerData: () => Promise<void>;
  navigateToRecorder: () => void;
  updateProfile: (profile: UserProfile) => Promise<void>;
  addExperience: (card: Omit<ExperienceCard, 'id' | 'createdAt'>) => Promise<void>;
  updateExperience: (card: ExperienceCard) => Promise<void>;
  removeExperience: (id: string) => Promise<void>;
  addCrew: (
    crew: Omit<Crew, 'id' | 'memberCount' | 'rank' | 'activityScore' | 'joined'>,
  ) => Promise<void>;
  toggleCrewJoin: (id: string) => Promise<void>;
  addGoal: (goal: Omit<Goal, 'id' | 'progress'>) => Promise<void>;
  toggleGoalItem: (goalId: string, itemId: string) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const tierByKey: Record<string, ReturnType<typeof getTier>> = {
  record_starter: { level: 4, name: '기록 입문자', min: 0, max: 180 },
  growth_explorer: { level: 5, name: '성장 탐험가', min: 180, max: 350 },
  study_master: { level: 6, name: '스터디 마스터', min: 350, max: 600 },
  gold_curator: { level: 7, name: '골드 큐레이터', min: 600, max: 900 },
  platinum_curator: { level: 8, name: '플래티넘 큐레이터', min: 900, max: 1200 },
};

const emptyState: AppState = {
  profile: defaultState.profile,
  experiences: [],
  crews: [],
  goals: [],
};

export function AppProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [state, setState] = useState<AppState>(emptyState);
  const [currentPage, setCurrentPage] = useState<PageId>('login');
  const [searchTerm, setSearchTerm] = useState('');
  const [isExperienceModalOpen, setModalOpen] = useState(false);
  const [isOnboardingOpen, setOnboardingOpenState] = useState(false);
  const [candidate, setCandidate] = useState<CandidateExperience | null>(null);
  const [userProgress, setUserProgress] = useState<UserProgress | null>(null);
  const [achievements, setAchievements] = useState<AchievementBadge[]>([]);
  const [rankings, setRankings] = useState<RankingEntry[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState('');
  const latestUserIdRef = useRef(userId);
  const refreshSequenceRef = useRef(0);
  latestUserIdRef.current = userId;

  const refreshServerData = useCallback(async () => {
    if (!userId) return;
    const expectedUserId = userId;
    const sequence = ++refreshSequenceRef.current;
    const isCurrentRequest = () =>
      latestUserIdRef.current === expectedUserId &&
      refreshSequenceRef.current === sequence;

    setDataLoading(true);
    setDataError('');
    try {
      const [
        experiences,
        progress,
        progressRows,
        profile,
        crews,
        goals,
        rankingRows,
      ] = await Promise.all([
        listArchiveExperiences(),
        getUserProgress(),
        getAchievementProgress(),
        getProfile(),
        listCrews(),
        listGoals(),
        listPersonalRankings(),
      ]);
      if (!isCurrentRequest()) return;
      setState({ profile, experiences, crews, goals });
      setUserProgress(progress);
      setRankings(rankingRows);
      setAchievements(progressRows.map((row) => ({
        id: row.achievement_id,
        title: row.name,
        description: row.description,
        category: row.category === 'evidence' ? 'balance' : row.category,
        requirementLabel: row.next_target ? `다음 단계 ${row.next_target}` : '최고 단계 달성',
        progress: row.progress_value,
        total: row.next_target ?? Math.max(1, row.progress_value),
        tier: row.current_tier ?? 'bronze',
        unlocked: row.current_tier !== null,
        icon: row.icon,
        earnedAt: row.first_unlocked_at ?? undefined,
      })));
    } catch (error) {
      if (!isCurrentRequest()) return;
      setDataError(error instanceof Error ? error.message : '데이터를 불러오지 못했습니다.');
    } finally {
      if (isCurrentRequest()) setDataLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    let active = true;
    refreshSequenceRef.current += 1;
    setCandidate(null);
    setModalOpen(false);
    setState(emptyState);
    setUserProgress(null);
    setAchievements([]);
    setRankings([]);

    if (!userId) {
      setDataLoading(false);
      setDataError('');
      setOnboardingOpenState(false);
      setCurrentPage((page) => page === 'signup' ? 'signup' : 'login');
      return () => {
        active = false;
      };
    }

    setCurrentPage('home');
    setOnboardingOpenState(
      window.localStorage.getItem(userStorageKey(ONBOARDING_KEY, userId)) !== 'true',
    );
    void refreshServerData();

    const candidateKey = userStorageKey(ACTIVE_CANDIDATE_KEY, userId);
    const candidateId = window.sessionStorage.getItem(candidateKey);
    if (candidateId) {
      void getExperienceDetail(candidateId)
        .then((value) => {
          if (!active || value.status !== 'candidate') {
            if (active) window.sessionStorage.removeItem(candidateKey);
            return;
          }
          setCandidate(value);
          setCurrentPage('archive');
          setModalOpen(true);
        })
        .catch(() => {
          if (active) setDataError('이전 AI 정리 결과를 불러오지 못했습니다.');
        });
    }

    return () => {
      active = false;
    };
  }, [refreshServerData, userId]);

  const tier = useMemo(
    () => tierByKey[userProgress?.tier_key ?? 'record_starter'] ?? tierByKey.record_starter,
    [userProgress?.tier_key],
  );

  const navigateToRecorder = useCallback(() => {
    setModalOpen(false);
    setCurrentPage('home');
    window.setTimeout(() => {
      document.querySelector<HTMLTextAreaElement>('#home-record-input')?.focus();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 0);
  }, []);

  const setExperienceModalOpen = (open: boolean) => {
    if (open && !candidate) {
      navigateToRecorder();
      return;
    }
    setModalOpen(open);
  };

  const setOnboardingOpen = (open: boolean) => {
    setOnboardingOpenState(open);
    if (!open && userId) {
      window.localStorage.setItem(userStorageKey(ONBOARDING_KEY, userId), 'true');
    }
  };

  const openCandidate = (value: CandidateExperience) => {
    setCandidate(value);
    if (userId) {
      window.sessionStorage.setItem(userStorageKey(ACTIVE_CANDIDATE_KEY, userId), value.id);
    }
    setCurrentPage('archive');
    setModalOpen(true);
  };

  const clearCandidate = () => {
    setCandidate(null);
    setModalOpen(false);
    if (userId) {
      window.sessionStorage.removeItem(userStorageKey(ACTIVE_CANDIDATE_KEY, userId));
    }
  };

  const mutate = async (request: () => Promise<unknown>) => {
    setDataError('');
    try {
      await request();
      await refreshServerData();
    } catch (error) {
      const message = error instanceof Error ? error.message : '요청을 처리하지 못했습니다.';
      setDataError(message);
      throw error;
    }
  };

  const updateProfile = (profile: UserProfile) =>
    mutate(async () => {
      await updateProfileRequest(profile);
      setState((previous) => ({ ...previous, profile }));
    });

  const addExperience: AppContextValue['addExperience'] = (card) =>
    mutate(() => createManualExperience(card));

  const updateExperience: AppContextValue['updateExperience'] = (card) =>
    mutate(() => updateExperienceRequest(card));

  const removeExperience: AppContextValue['removeExperience'] = async (id) => {
    const card = state.experiences.find((experience) => experience.id === id);
    if (!card) return;
    await mutate(() => trashExperience(card));
  };

  const addCrew: AppContextValue['addCrew'] = (crew) =>
    mutate(() => createCrewRequest(crew));

  const toggleCrewJoin: AppContextValue['toggleCrewJoin'] = (id) =>
    mutate(() => toggleCrewMembership(id));

  const addGoal: AppContextValue['addGoal'] = (goal) =>
    mutate(() => createGoalRequest(goal));

  const toggleGoalItem: AppContextValue['toggleGoalItem'] = (goalId, itemId) =>
    mutate(() => toggleGoalItemRequest(goalId, itemId));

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
    userProgress,
    rankings,
    candidate,
    dataLoading,
    dataError,
    openCandidate,
    clearCandidate,
    refreshServerData,
    navigateToRecorder,
    updateProfile,
    addExperience,
    updateExperience,
    removeExperience,
    addCrew,
    toggleCrewJoin,
    addGoal,
    toggleGoalItem,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp은 AppProvider 내부에서 사용해야 합니다.');
  return context;
}
