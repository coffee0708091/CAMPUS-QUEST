import { useEffect, useState } from 'react';

/**
 * JSON 직렬화가 가능한 값을 localStorage와 동기화하는 간단한 훅입니다.
 * 서버 동기화가 추가되면 이 훅 대신 React Query 같은 서버 상태 계층을 사용할 수 있습니다.
 */
export function useLocalStorage<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = window.localStorage.getItem(key);
      return stored ? (JSON.parse(stored) as T) : initialValue;
    } catch {
      return initialValue;
    }
  });

  useEffect(() => {
    window.localStorage.setItem(key, JSON.stringify(value));
  }, [key, value]);

  return [value, setValue] as const;
}
