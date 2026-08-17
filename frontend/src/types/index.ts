/**
 * 화면과 데이터 모델에서 공통으로 사용하는 타입 모음입니다.
 * 백엔드가 생기면 API 응답 타입과 도메인 타입을 분리하는 편이 좋습니다.
 */

export type PageId =
  | 'login'
  | 'signup'
  | 'home'
  | 'archive'
  | 'crew'
  | 'achievements'
  | 'ranking'
  | 'guide'
  | 'settings';

export type ActivityCategory =
  | 'study'
  | 'play'
  | 'community'
  | 'project'
  | 'career';

export type Visibility = 'public' | 'private';

export interface UserProfile {
  nickname: string;
  hobbies: string[];
  grade: string;
  studentId: string;
  studyRatio: number;
  major: string;
  careerInterest: string;
  university: string;
  bio: string;
}

export interface ExperienceCard {
  id: string;
  title: string;
  category: ActivityCategory;
  date: string;
  summary: string;
  detail: string;
  evidenceName?: string;
  points: number;
  visibility: Visibility;
  accent: string;
  createdAt: string;
  version?: number;
}

export type AchievementTier = 'bronze' | 'silver' | 'gold' | 'platinum';

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  category: ActivityCategory | 'balance';
  requirementLabel: string;
  progress: number;
  total: number;
  tier: AchievementTier;
  unlocked: boolean;
  icon: string;
  earnedAt?: string;
}

export interface Crew {
  id: string;
  name: string;
  description: string;
  visibility: Visibility;
  memberCount: number;
  capacity: number;
  rank: number;
  activityScore: number;
  tags: string[];
  nextActivity: string;
  joined: boolean;
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
  source?: 'ai' | 'community' | 'personal';
}

export interface Goal {
  id: string;
  title: string;
  category: ActivityCategory;
  targetDate: string;
  progress: number;
  required: ChecklistItem[];
  optional: ChecklistItem[];
}

export interface AppState {
  profile: UserProfile;
  experiences: ExperienceCard[];
  crews: Crew[];
  goals: Goal[];
}
