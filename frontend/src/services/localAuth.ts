import type { UserProfile } from '../types';

export interface LocalAccount {
  id: string;
  email: string;
  password: string;
  profile: UserProfile;
  createdAt: string;
}

const ACCOUNTS_KEY = 'cq-local-accounts-v1';
export const SESSION_KEY = 'cq-signup-completed-v1';
const CURRENT_ACCOUNT_KEY = 'cq-current-account-v1';

export function getLocalAccounts(): LocalAccount[] {
  try {
    return JSON.parse(window.localStorage.getItem(ACCOUNTS_KEY) || '[]');
  } catch {
    return [];
  }
}

export function createLocalAccount(email: string, password: string, profile: UserProfile) {
  const normalizedEmail = email.trim().toLowerCase();
  const accounts = getLocalAccounts();
  if (accounts.some((account) => account.email === normalizedEmail)) {
    return { ok: false as const, message: '이미 가입된 이메일입니다.' };
  }

  const account: LocalAccount = {
    id: crypto.randomUUID(),
    email: normalizedEmail,
    password,
    profile,
    createdAt: new Date().toISOString(),
  };
  window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([...accounts, account]));
  startLocalSession(account);
  return { ok: true as const, account };
}

export function loginLocalAccount(email: string, password: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const account = getLocalAccounts().find((item) => item.email === normalizedEmail);
  if (!account || account.password !== password) {
    return { ok: false as const, message: '이메일 또는 비밀번호가 올바르지 않습니다.' };
  }
  startLocalSession(account);
  return { ok: true as const, account };
}

export function startLocalSession(account: LocalAccount) {
  window.localStorage.setItem(SESSION_KEY, 'true');
  window.localStorage.setItem(CURRENT_ACCOUNT_KEY, account.id);
}

export function logoutLocalAccount() {
  window.localStorage.removeItem(SESSION_KEY);
  window.localStorage.removeItem(CURRENT_ACCOUNT_KEY);
}
