import type {
  AchievementBadge,
  ActivityCategory,
  ExperienceCard,
} from '../types';

function countCategory(cards: ExperienceCard[], category: ActivityCategory) {
  return cards.filter((card) => card.category === category).length;
}

/**
 * 경험 카드 개수와 조합을 업적 카드로 변환하는 프론트엔드용 규칙 엔진입니다.
 * 실제 서비스에서는 악용 방지와 일관성을 위해 서버에서 계산하는 편이 안전합니다.
 */
export function buildAchievements(cards: ExperienceCard[]): AchievementBadge[] {
  const study = countCategory(cards, 'study');
  const play = countCategory(cards, 'play');
  const community = countCategory(cards, 'community');
  const project = countCategory(cards, 'project');
  const career = countCategory(cards, 'career');
  const publicCards = cards.filter((card) => card.visibility === 'public').length;
  const evidenceCards = cards.filter((card) => Boolean(card.evidenceName)).length;

  const definitions: Omit<AchievementBadge, 'unlocked' | 'earnedAt'>[] = [
    {
      id: 'first-record',
      title: '첫 기록자',
      description: '나의 경험을 처음으로 카드에 남겼어요.',
      category: 'balance',
      requirementLabel: '경험 카드 1개',
      progress: cards.length,
      total: 1,
      tier: 'bronze',
      icon: '✦',
    },
    {
      id: 'study-master',
      title: '스터디 마스터',
      description: '배움의 과정을 꾸준히 기록하고 연결했어요.',
      category: 'study',
      requirementLabel: 'STUDY 카드 6개',
      progress: study,
      total: 6,
      tier: 'silver',
      icon: 'B',
    },
    {
      id: 'play-explorer',
      title: '일상 탐험가',
      description: '새로운 장소와 경험을 적극적으로 발견했어요.',
      category: 'play',
      requirementLabel: 'PLAY 카드 5개',
      progress: play,
      total: 5,
      tier: 'gold',
      icon: '◉',
    },
    {
      id: 'crew-connector',
      title: '함께하는 연결자',
      description: '사람들과 협업하고 공동체 경험을 쌓았어요.',
      category: 'community',
      requirementLabel: 'COMMUNITY 카드 3개',
      progress: community,
      total: 3,
      tier: 'silver',
      icon: 'C',
    },
    {
      id: 'project-maker',
      title: '프로젝트 메이커',
      description: '아이디어를 실제 결과물로 만드는 경험을 반복했어요.',
      category: 'project',
      requirementLabel: 'PROJECT 카드 4개',
      progress: project,
      total: 4,
      tier: 'gold',
      icon: 'M',
    },
    {
      id: 'career-pathfinder',
      title: '커리어 길잡이',
      description: '진로 탐색과 취업 준비를 구체적인 행동으로 옮겼어요.',
      category: 'career',
      requirementLabel: 'CAREER 카드 3개',
      progress: career,
      total: 3,
      tier: 'gold',
      icon: 'P',
    },
    {
      id: 'evidence-keeper',
      title: '근거 수집가',
      description: '파일과 사진을 함께 남겨 신뢰도 높은 기록을 만들었어요.',
      category: 'study',
      requirementLabel: '증빙 포함 카드 5개',
      progress: evidenceCards,
      total: 5,
      tier: 'silver',
      icon: '✓',
    },
    {
      id: 'open-sharer',
      title: '경험 공유자',
      description: '다른 사용자에게 도움이 되도록 경험을 공개했어요.',
      category: 'community',
      requirementLabel: '공개 카드 10개',
      progress: publicCards,
      total: 10,
      tier: 'gold',
      icon: '↗',
    },
    {
      id: 'balance-architect',
      title: '밸런스 설계자',
      description: '공부와 놀이를 모두 기록하며 나만의 균형을 만들었어요.',
      category: 'balance',
      requirementLabel: 'STUDY 4개 + PLAY 4개',
      progress: Math.min(study, 4) + Math.min(play, 4),
      total: 8,
      tier: 'platinum',
      icon: '∞',
    },
  ];

  return definitions.map((badge) => {
    const unlocked = badge.progress >= badge.total;
    return {
      ...badge,
      unlocked,
      earnedAt: unlocked ? '2026-07-20' : undefined,
    };
  });
}

export function getTier(cards: ExperienceCard[]) {
  const points = cards.reduce((sum, card) => sum + card.points, 0);

  if (points >= 900) return { level: 8, name: '플래티넘 큐레이터', min: 900, max: 1200 };
  if (points >= 600) return { level: 7, name: '골드 큐레이터', min: 600, max: 900 };
  if (points >= 350) return { level: 6, name: '스터디 마스터', min: 350, max: 600 };
  if (points >= 180) return { level: 5, name: '성장 탐험가', min: 180, max: 350 };
  return { level: 4, name: '기록 입문자', min: 0, max: 180 };
}
