import type { ActivityCategory, ExperienceCard } from '../types';

export interface SuggestedActivity {
  title: string;
  reason: string;
  category: ActivityCategory;
  effort: '가볍게' | '보통' | '집중';
}

/**
 * 데모용 추천 함수입니다. 사용자의 부족한 경험 영역을 기준으로 활동을 제안합니다.
 * 이후 실제 AI 추천 API의 응답 형태를 이 인터페이스에 맞추면 UI 변경을 최소화할 수 있습니다.
 */
export function suggestActivities(cards: ExperienceCard[]): SuggestedActivity[] {
  const count = (category: ActivityCategory) =>
    cards.filter((card) => card.category === category).length;

  const candidates: Array<SuggestedActivity & { score: number }> = [
    {
      title: '관심 직무 공고 3개 비교하기',
      reason: '현재 기록에서 커리어 탐색 경험이 가장 적어요.',
      category: 'career',
      effort: '가볍게',
      score: 10 - count('career'),
    },
    {
      title: '작은 결과물 1개 공개하기',
      reason: '프로젝트 경험을 다른 사람의 피드백과 연결할 수 있어요.',
      category: 'project',
      effort: '보통',
      score: 8 - count('project'),
    },
    {
      title: '새로운 사람과 30분 커피챗',
      reason: '커뮤니티 경험을 진로 정보와 연결하기 좋아요.',
      category: 'community',
      effort: '가볍게',
      score: 7 - count('community'),
    },
    {
      title: '이번 주 배운 내용 1페이지 정리',
      reason: '학습 기록을 짧게 반복하면 포트폴리오 재료가 쌓여요.',
      category: 'study',
      effort: '가볍게',
      score: 6 - count('study'),
    },
    {
      title: '친구와 새로운 장소 한 곳 탐방',
      reason: '즐거운 경험을 관계와 기록으로 동시에 남길 수 있어요.',
      category: 'play',
      effort: '보통',
      score: 5 - count('play'),
    },
  ];

  return candidates.sort((a, b) => b.score - a.score).slice(0, 3);
}
