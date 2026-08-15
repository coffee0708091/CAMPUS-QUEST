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

export type ActivityType =
  | 'project'
  | 'competition'
  | 'club'
  | 'course'
  | 'volunteer'
  | 'internship'
  | 'part_time'
  | 'research'
  | 'certificate'
  | 'other';

export type EvidenceType =
  | 'participation_document'
  | 'result_document'
  | 'certificate'
  | 'photo'
  | 'presentation'
  | 'link'
  | 'text_only'
  | 'other';

export type ExperienceStatus =
  | 'draft'
  | 'processing'
  | 'candidate'
  | 'confirmed'
  | 'failed';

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
  rankingVisible: boolean;
}

export interface ExperienceAttachment {
  id: string;
  originalName: string;
  storageKey: string;
  mime: string;
  size: number;
}

export interface ExperiencePublication {
  stagedSnapshotId?: string;
  stagedSourceVersion?: number;
  reviewStatus?: 'clear' | 'review_required' | 'blocked';
  sensitivityLabels: string[];
  publishedSnapshotId?: string;
  publishedAt?: string;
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
  activityType?: ActivityType;
  evidenceType?: EvidenceType;
  status?: ExperienceStatus;
  version?: number;
  organization?: string;
  confidence?: number;
  needsConfirmation?: boolean;
  attachments?: ExperienceAttachment[];
  publication?: ExperiencePublication;
}

export interface DraftAttachmentInput {
  file_name: string;
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
  size: number;
}

export interface DraftInput {
  sourceText: string;
  files: File[];
}

export interface ReservedUpload {
  attachment_id: string;
  storage_key: string;
}

export interface CandidateExperience {
  id: string;
  title: string;
  category: ActivityCategory;
  activity_type: ActivityType;
  activity_date: string | null;
  organization: string | null;
  description: string;
  evidence_type: EvidenceType;
  confidence: number;
  needs_confirmation: boolean;
  status: 'candidate';
  version: number;
  attachments?: Array<{
    id: string;
    original_name: string;
    storage_key: string;
  }>;
}

export interface ConfirmExperienceInput {
  experienceId: string;
  expectedVersion: number;
  title: string;
  category: ActivityCategory;
  activityType: ActivityType;
  activityDate: string | null;
  organization: string | null;
  description: string;
  evidenceType: EvidenceType;
}

export interface UserProgress {
  total_points: number;
  confirmed_count: number;
  evidence_count: number;
  study_count: number;
  play_count: number;
  community_count: number;
  project_count: number;
  career_count: number;
  tier_key: string;
}

export interface AchievementProgressRecord {
  achievement_id: string;
  name: string;
  description: string;
  icon: string;
  category: ActivityCategory | 'balance' | 'evidence';
  progress_value: number;
  target_count: number;
  current_tier: AchievementTier | null;
  next_target: number | null;
  first_unlocked_at: string | null;
}

export type AchievementTier = 'bronze' | 'silver' | 'gold' | 'platinum';

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  category: ActivityCategory | 'balance' | 'evidence';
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

export interface PersonalRankingEntry {
  id: string;
  rank: number;
  name: string;
  detail: string;
  score: number;
  achievements: number;
  records: number;
  isCurrent: boolean;
}

export interface CrewRankingEntry {
  id: string;
  rank: number;
  name: string;
  score: number;
  memberCount: number;
  completedExperiences: number;
  isJoined: boolean;
}
