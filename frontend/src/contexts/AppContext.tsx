import { useIsFetching, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { defaultProfile } from '../data/initialState';
import { getExperienceDetail, getProfile, updateProfile as updateProfileRequest } from '../services/api';
import type { CandidateExperience, PageId, UserProfile } from '../types';
import { useAuth } from './AuthContext';

const ACTIVE_CANDIDATE_KEY = 'cq-active-candidate-id';
const ONBOARDING_KEY = 'cq-onboarding-completed-v1';

function userStorageKey(prefix: string, userId: string) {
  return `${prefix}:${userId}`;
}

export function campusQueryRoot(userId: string | null) {
  return ['campus', userId ?? 'signed-out'] as const;
}

export function campusQueryKey(userId: string | null, resource: string) {
  return [...campusQueryRoot(userId), resource] as const;
}

interface AppContextValue {
  profile: UserProfile;
  currentPage: PageId;
  setCurrentPage: (page: PageId) => void;
  searchTerm: string;
  setSearchTerm: (value: string) => void;
  isExperienceModalOpen: boolean;
  setExperienceModalOpen: (open: boolean) => void;
  isOnboardingOpen: boolean;
  setOnboardingOpen: (open: boolean) => void;
  candidate: CandidateExperience | null;
  dataLoading: boolean;
  dataError: string;
  reportDataError: (error?: unknown) => void;
  openCandidate: (value: CandidateExperience) => void;
  clearCandidate: () => void;
  refreshServerData: () => Promise<void>;
  navigateToRecorder: () => void;
  updateProfile: (profile: UserProfile) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '요청을 처리하지 못했습니다.';
}

export function AppProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const queryClient = useQueryClient();
  const previousUserIdRef = useRef<string | null>(null);
  const [currentPage, setCurrentPage] = useState<PageId>('login');
  const [searchTerm, setSearchTerm] = useState('');
  const [isExperienceModalOpen, setModalOpen] = useState(false);
  const [isOnboardingOpen, setOnboardingOpenState] = useState(false);
  const [candidate, setCandidate] = useState<CandidateExperience | null>(null);
  const [dataError, setDataError] = useState('');
  const [restoringCandidate, setRestoringCandidate] = useState(false);

  const profileQuery = useQuery({
    queryKey: campusQueryKey(userId, 'profile'),
    queryFn: getProfile,
    enabled: Boolean(userId),
  });
  const activeFetches = useIsFetching({ queryKey: campusQueryRoot(userId) });

  const reportDataError = useCallback((error?: unknown) => {
    setDataError(error ? errorMessage(error) : '');
  }, []);

  const refreshServerData = useCallback(async () => {
    if (!userId) return;
    setDataError('');
    await queryClient.invalidateQueries({
      queryKey: campusQueryRoot(userId),
      refetchType: 'all',
    });
  }, [queryClient, userId]);

  useEffect(() => {
    const previousUserId = previousUserIdRef.current;
    if (previousUserId && previousUserId !== userId) {
      queryClient.removeQueries({ queryKey: campusQueryRoot(previousUserId) });
    }
    previousUserIdRef.current = userId;
  }, [queryClient, userId]);

  useEffect(() => queryClient.getQueryCache().subscribe((event) => {
    const key = event.query.queryKey;
    if (key[0] !== 'campus' || key[1] !== (userId ?? 'signed-out')) return;
    if (event.query.state.status === 'error') {
      setDataError(errorMessage(event.query.state.error));
    }
  }), [queryClient, userId]);

  useEffect(() => {
    let active = true;
    setCandidate(null);
    setModalOpen(false);
    setDataError('');

    if (!userId) {
      setRestoringCandidate(false);
      setOnboardingOpenState(false);
      setCurrentPage((page) => page === 'signup' ? 'signup' : 'login');
      return () => {
        active = false;
      };
    }

    setCurrentPage('home');
    setOnboardingOpenState(false);

    const candidateKey = userStorageKey(ACTIVE_CANDIDATE_KEY, userId);
    const candidateId = window.sessionStorage.getItem(candidateKey);
    if (!candidateId) {
      setRestoringCandidate(false);
      return () => {
        active = false;
      };
    }

    setRestoringCandidate(true);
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
      .catch((error) => {
        if (active) setDataError(errorMessage(error));
      })
      .finally(() => {
        if (active) setRestoringCandidate(false);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!userId || !profileQuery.isSuccess) return;
    setOnboardingOpenState(
      window.localStorage.getItem(userStorageKey(ONBOARDING_KEY, userId)) !== 'true',
    );
  }, [profileQuery.isSuccess, userId]);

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

  const updateProfile = async (profile: UserProfile) => {
    if (!userId) return;
    setDataError('');
    try {
      await updateProfileRequest(profile);
      queryClient.setQueryData(campusQueryKey(userId, 'profile'), profile);
      await queryClient.invalidateQueries({
        queryKey: campusQueryRoot(userId),
        refetchType: 'all',
      });
    } catch (error) {
      setDataError(errorMessage(error));
      throw error;
    }
  };

  const value = useMemo<AppContextValue>(() => ({
    profile: profileQuery.data ?? defaultProfile,
    currentPage,
    setCurrentPage,
    searchTerm,
    setSearchTerm,
    isExperienceModalOpen,
    setExperienceModalOpen,
    isOnboardingOpen,
    setOnboardingOpen,
    candidate,
    dataLoading: activeFetches > 0 || restoringCandidate,
    dataError,
    reportDataError,
    openCandidate,
    clearCandidate,
    refreshServerData,
    navigateToRecorder,
    updateProfile,
  }), [
    activeFetches,
    candidate,
    currentPage,
    dataError,
    isExperienceModalOpen,
    isOnboardingOpen,
    profileQuery.data,
    refreshServerData,
    reportDataError,
    restoringCandidate,
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp은 AppProvider 내부에서 사용해야 합니다.');
  return context;
}
