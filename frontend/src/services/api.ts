/**
 * 백엔드 연동을 위한 교체 지점입니다.
 * 현재 화면은 AppContext + localStorage만 사용하므로 실제 네트워크 요청은 없습니다.
 *
 * 예시:
 * export async function fetchExperiences() {
 *   const response = await fetch('/api/experiences');
 *   if (!response.ok) throw new Error('경험 카드를 불러오지 못했습니다.');
 *   return response.json();
 * }
 */
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api';
