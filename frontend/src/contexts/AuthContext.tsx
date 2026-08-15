import type { Session, User } from '@supabase/supabase-js';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { isSupabaseConfigured, requireSupabase, supabase } from '../lib/supabase';
import type { UserProfile } from '../types';

interface AuthContextValue {
  configured: boolean;
  loading: boolean;
  session: Session | null;
  user: User | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (
    email: string,
    password: string,
    profile: UserProfile,
  ) => Promise<{ confirmationRequired: boolean }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function signupMetadata(profile: UserProfile) {
  const grade = Number.parseInt(profile.grade, 10);
  return {
    nickname: profile.nickname,
    hobbies: profile.hobbies,
    grade: Number.isInteger(grade) ? String(grade) : '1',
    student_id: profile.studentId,
    study_ratio: String(profile.studyRatio),
    major: profile.major,
    career_interest: profile.careerInterest,
    university: profile.university,
    bio: profile.bio,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setLoading(false);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      configured: isSupabaseConfigured,
      loading,
      session,
      user: session?.user ?? null,
      signIn: async (email, password) => {
        const { error } = await requireSupabase().auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
      },
      signUp: async (email, password, profile) => {
        const { data, error } = await requireSupabase().auth.signUp({
          email,
          password,
          options: { data: signupMetadata(profile) },
        });
        if (error) throw error;
        return { confirmationRequired: data.session === null };
      },
      signOut: async () => {
        const { error } = await requireSupabase().auth.signOut();
        if (error) throw error;
      },
    }),
    [loading, session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth는 AuthProvider 내부에서 사용해야 합니다.');
  return context;
}
