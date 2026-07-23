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
import { defaultState } from '../data/mockData';
import {
  getAchievementProgress,
  getExperienceDetail,
  getUserProgress,
  listArchiveExperiences,
} from '../services/api';
import type { getTier } from '../services/achievementEngine';
import type {
  AchievementBadge,
  AppState,
  CandidateExperience,
  Crew,
  Goal,
  PageId,
  UserProfile,
  UserProgress,
} from '../types';
import { useAuth } from './AuthContext';

const ACTIVE_CANDIDATE_KEY = 'cq-active-candidate-id';

function getActiveCandidateKey(userId: string) {
  return `${ACTIVE_CANDIDATE_KEY}:${userId}`;
}

interface AppContextValue {
  state: AppState;
  currentPage: PageId;
  setCurrentPage: (page: PageId) => void;
  searchTerm: string;
  setSearchTerm: (value: string) => void;
  isExperienceModalOpen: boolean;
  setExperienceModalOpen: (open: boolean) => void;
  achievements: AchievementBadge[];
  tier: ReturnType<typeof getTier>;
  userProgress: UserProgress | null;
  candidate: CandidateExperience | null;
  dataLoading: boolean;
  dataError: string;
  openCandidate: (value: CandidateExperience) => void;
  clearCandidate: () => void;
  refreshServerData: () => Promise<void>;
  navigateToRecorder: () => void;
  updateProfile: (profile: UserProfile) => void;
  setOnboardingOpen: (open: boolean) => void;
  resetDemo: () => void;
  addCrew: (crew: Omit<Crew, 'id' | 'rank' | 'activityScore' | 'joined'>) => void;
  toggleCrewJoin: (id: string) => void;
  addGoal: (goal: Omit<Goal, 'id' | 'progress'>) => void;
  toggleGoalItem: (goalId: string, itemId: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const tierByKey: Record<string, ReturnType<typeof getTier>> = {
  record_starter: { level: 4, name: '기록 입문자', min: 0, max: 180 },
  growth_explorer: { level: 5, name: '성장 탐험가', min: 180, max: 350 },
  study_master: { level: 6, name: '스터디 마스터', min: 350, max: 600 },
  gold_curator: { level: 7, name: '골드 큐레이터', min: 600, max: 900 },
  platinum_curator: { level: 8, name: '플래티넘 큐레이터', min: 900, max: 1200 },
};

export function AppProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [state, setState] = useState<AppState>(() => ({
    ...defaultState,
    experiences: [],
  }));
  const [currentPage, setCurrentPage] = useState<PageId>('home');
  const [searchTerm, setSearchTerm] = useState('');
  const [isExperienceModalOpen, setModalOpen] = useState(false);
  const [candidate, setCandidate] = useState<CandidateExperience | null>(null);
  const [userProgress, setUserProgress] = useState<UserProgress | null>(null);
  const [achievements, setAchievements] = useState<AchievementBadge[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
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
      const [experiences, progress, progressRows] = await Promise.all([
        listArchiveExperiences(),
        getUserProgress(),
        getAchievementProgress(),
      ]);
      if (!isCurrentRequest()) return;
      setState((previous) => ({ ...previous, experiences }));
      setUserProgress(progress);
      setAchievements(progressRows.map((row) => ({
        id: row.achievement_id,
        title: row.name,
        description: row.description,
        category: row.category,
        requirementLabel: row.next_target
          ? `다음 단계 ${row.next_target}`
          : '최고 단계 달성',
        progress: row.progress_value,
        total: row.next_target ?? Math.max(1, row.progress_value),
        tier: row.current_tier ?? 'bronze',
        unlocked: row.current_tier !== null,
        icon: row.icon,
        earnedAt: row.first_unlocked_at ?? undefined,
      })));
    } catch {
      if (!isCurrentRequest()) return;
      setDataError('데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      if (isCurrentRequest()) setDataLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    let active = true;

    setCandidate(null);
    setModalOpen(false);
    setState((previous) => ({ ...previous, experiences: [] }));
    setUserProgress(null);
    setAchievements([]);
    refreshSequenceRef.current += 1;

    if (!userId) {
      setDataLoading(false);
      setDataError('');
      return () => {
        active = false;
      };
    }

    void refreshServerData();

    const activeCandidateKey = getActiveCandidateKey(userId);
    const activeCandidateId = window.sessionStorage.getItem(activeCandidateKey);
    if (!activeCandidateId) {
      return () => {
        active = false;
      };
    }

    void getExperienceDetail(activeCandidateId)
      .then((value) => {
        if (!active) return;
        if (window.sessionStorage.getItem(activeCandidateKey) !== activeCandidateId) return;

        if (value.status !== 'candidate') {
          window.sessionStorage.removeItem(activeCandidateKey);
          return;
        }
        setCandidate(value);
        setCurrentPage('archive');
        setModalOpen(true);
      })
      .catch(() => {
        if (!active) return;
        setDataError('이전 AI 정리 결과를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
      });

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

  const openCandidate = (value: CandidateExperience) => {
    setCandidate(value);
    if (userId) {
      window.sessionStorage.setItem(getActiveCandidateKey(userId), value.id);
    }
    setCurrentPage('archive');
    setModalOpen(true);
  };

  const clearCandidate = () => {
    setCandidate(null);
    setModalOpen(false);
    if (userId) {
      window.sessionStorage.removeItem(getActiveCandidateKey(userId));
    }
  };

  const updateProfile = (profile: UserProfile) => {
    setState((previous) => ({ ...previous, profile }));
  };

  const addCrew: AppContextValue['addCrew'] = (crew) => {
    setState((previous) => ({
      ...previous,
      crews: [{ ...crew, id: `crew-${crypto.randomUUID()}`, rank: previous.crews.length + 1, activityScore: 0, joined: true }, ...previous.crews],
    }));
  };

  const toggleCrewJoin = (id: string) => {
    setState((previous) => ({
      ...previous,
      crews: previous.crews.map((crew) => crew.id === id
        ? { ...crew, joined: !crew.joined, memberCount: Math.max(0, crew.memberCount + (crew.joined ? -1 : 1)) }
        : crew),
    }));
  };

  const addGoal: AppContextValue['addGoal'] = (goal) => {
    setState((previous) => ({
      ...previous,
      goals: [{ ...goal, id: `goal-${crypto.randomUUID()}`, progress: 0 }, ...previous.goals],
    }));
  };

  const toggleGoalItem = (goalId: string, itemId: string) => {
    setState((previous) => ({
      ...previous,
      goals: previous.goals.map((goal) => {
        if (goal.id !== goalId) return goal;
        const toggle = (items: Goal['required']) => items.map((item) => (
          item.id === itemId ? { ...item, done: !item.done } : item
        ));
        const required = toggle(goal.required);
        const optional = toggle(goal.optional);
        const allItems = [...required, ...optional];
        const progress = allItems.length
          ? Math.round((allItems.filter((item) => item.done).length / allItems.length) * 100)
          : 0;
        return { ...goal, required, optional, progress };
      }),
    }));
  };

  return (
    <AppContext.Provider value={{
      state,
      currentPage,
      setCurrentPage,
      searchTerm,
      setSearchTerm,
      isExperienceModalOpen,
      setExperienceModalOpen,
      achievements,
      tier,
      userProgress,
      candidate,
      dataLoading,
      dataError,
      openCandidate,
      clearCandidate,
      refreshServerData,
      navigateToRecorder,
      updateProfile,
      setOnboardingOpen: (open) => {
        if (open) setCurrentPage('settings');
      },
      resetDemo: () => void refreshServerData(),
      addCrew,
      toggleCrewJoin,
      addGoal,
      toggleGoalItem,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp은 AppProvider 내부에서 사용해야 합니다.');
  return context;
}
