import type { AppState, Crew, ExperienceCard, Goal, UserProfile } from '../types';
import { defaultState } from '../data/mockData';
import { requireSupabaseConfig, supabase } from './supabase';

type Row = Record<string, any>;
const accents: Record<string, string> = { study: 'blue', play: 'coral', community: 'amber', project: 'indigo', career: 'gold' };

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

function gradeNumber(value: string) {
  const grade = Number.parseInt(value, 10);
  return Number.isFinite(grade) ? Math.min(6, Math.max(1, grade)) : 1;
}

export async function signIn(email: string, password: string) {
  requireSupabaseConfig();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  check(error);
}

export async function signUp(email: string, password: string, profile: UserProfile) {
  requireSupabaseConfig();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: {
      nickname: profile.nickname,
      hobbies: profile.hobbies,
      grade: gradeNumber(profile.grade),
      student_id: profile.studentId,
      study_ratio: profile.studyRatio,
      major: profile.major,
      career_interest: profile.careerInterest,
      university: profile.university,
      bio: profile.bio,
    } },
  });
  check(error);
  return { emailConfirmationRequired: !data.session };
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  check(error);
}

function profileFrom(row: Row | null): UserProfile {
  if (!row) return defaultState.profile;
  return {
    nickname: String(row.nickname ?? ''), hobbies: Array.isArray(row.hobbies) ? row.hobbies.map(String) : [],
    grade: `${Number(row.grade ?? 1)}학년`, studentId: String(row.student_id ?? ''),
    studyRatio: 100 - Number(row.play_ratio ?? 40), major: String(row.department ?? ''),
    careerInterest: String(row.career_interest ?? ''), university: String(row.university ?? ''), bio: String(row.bio ?? ''),
  };
}

function experienceFrom(row: Row): ExperienceCard {
  const category = String(row.category ?? 'study') as ExperienceCard['category'];
  const detail = String(row.description ?? row.source_text ?? '');
  return {
    id: String(row.id), title: String(row.title ?? '제목 없는 경험'), category,
    date: String(row.activity_date ?? '').slice(0, 10), summary: detail.length > 72 ? `${detail.slice(0, 72)}...` : detail,
    detail, evidenceName: row.file_name ? String(row.file_name) : undefined, points: Number(row.points ?? 20),
    visibility: 'private', accent: accents[category] ?? 'blue', createdAt: String(row.created_at), version: Number(row.version ?? 1),
  };
}

function crewFrom(row: Row): Crew {
  return {
    id: String(row.id), name: String(row.name), description: String(row.description ?? ''),
    visibility: String(row.visibility ?? 'public') as Crew['visibility'], memberCount: Number(row.member_count ?? 0),
    capacity: Number(row.capacity ?? 8), rank: Number(row.rank ?? 0), activityScore: Number(row.activity_score ?? 0),
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [], nextActivity: String(row.next_activity ?? ''), joined: Boolean(row.joined),
  };
}

export async function loadAppState(): Promise<AppState> {
  requireSupabaseConfig();
  const [profile, experiences, crews, goals, items] = await Promise.all([
    supabase.from('profiles').select('*').single(),
    supabase.from('experiences').select('*').eq('status', 'confirmed').order('created_at', { ascending: false }),
    supabase.rpc('list_crews'),
    supabase.from('user_goals').select('*').order('target_date'),
    supabase.from('user_goal_items').select('*').order('sort_order'),
  ]);
  [profile.error, experiences.error, crews.error, goals.error, items.error].forEach(check);
  const itemRows = (items.data ?? []) as Row[];
  return {
    profile: profileFrom(profile.data), experiences: ((experiences.data ?? []) as Row[]).map(experienceFrom),
    crews: ((crews.data ?? []) as Row[]).map(crewFrom),
    goals: ((goals.data ?? []) as Row[]).map((goal): Goal => {
      const own = itemRows.filter((item) => item.goal_id === goal.id);
      const convert = (item: Row) => ({ id: String(item.id), label: String(item.label), done: Boolean(item.done), source: String(item.source) as 'ai' | 'community' | 'personal' });
      const required = own.filter((item) => item.required).map(convert);
      const optional = own.filter((item) => !item.required).map(convert);
      const all = [...required, ...optional];
      return { id: String(goal.id), title: String(goal.title), category: String(goal.category) as Goal['category'], targetDate: String(goal.target_date), required, optional, progress: all.length ? Math.round(all.filter((item) => item.done).length / all.length * 100) : 0 };
    }),
  };
}

export async function saveProfile(profile: UserProfile) {
  const { error } = await supabase.rpc('update_my_profile', {
    p_nickname: profile.nickname, p_hobbies: profile.hobbies, p_grade: gradeNumber(profile.grade), p_student_id: profile.studentId,
    p_study_ratio: profile.studyRatio, p_major: profile.major, p_career_interest: profile.careerInterest,
    p_university: profile.university, p_bio: profile.bio, p_ranking_visible: false,
  });
  check(error);
}

export async function createExperience(card: Omit<ExperienceCard, 'id' | 'createdAt'>) {
  const base = { p_title: card.title, p_category: card.category, p_activity_type: 'other', p_activity_date: card.date || null, p_organization: '', p_description: card.detail, p_evidence_type: card.evidenceName ? 'other' : 'text_only' };
  const { data, error } = await supabase.rpc('create_manual_experience', { ...base, p_source_text: card.detail });
  check(error);
  const created = (data as { experience: Row }).experience;
  const { error: confirmError } = await supabase.rpc('confirm_experience', { ...base, p_experience_id: created.id, p_expected_version: created.version });
  check(confirmError);
}

export async function analyzeExperience(sourceText: string, file?: File) {
  const attachments = file ? [{ file_name: file.name, mime_type: file.type, size_bytes: file.size }] : [];
  const { data: draftData, error: draftError } = await supabase.rpc('create_experience_draft', {
    p_source_text: sourceText,
    p_attachments: attachments,
  });
  check(draftError);
  const draft = draftData as { experience: Row; uploads: Array<{ storage_key: string }> };
  const experienceId = String(draft.experience.id);

  try {
    if (file) {
      const upload = draft.uploads[0];
      if (!upload) throw new Error('업로드 예약 정보를 받지 못했습니다.');
      const { error } = await supabase.storage.from('experience-files').upload(upload.storage_key, file, {
        contentType: file.type,
        upsert: false,
      });
      check(error);
    }

    const clientRequestId = crypto.randomUUID();
    let result: Row | null = null;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const { data, error } = await supabase.functions.invoke('organize-experience', {
        body: { experience_id: experienceId, client_request_id: clientRequestId, product_key: 'basic' },
      });
      check(error);
      const response = data as Row;
      result = response;
      if (response.status === 'candidate') break;
      if (response.error) throw new Error(String((response.error as Row).message ?? 'AI 분석에 실패했습니다.'));
      await new Promise((resolve) => window.setTimeout(resolve, Number(response.retry_after_ms ?? 750)));
    }

    if (!result || result.status !== 'candidate') throw new Error('AI 분석이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.');
    const candidate = result.candidate as Row;
    const { error: confirmError } = await supabase.rpc('confirm_experience', {
      p_experience_id: experienceId,
      p_expected_version: Number(result.version),
      p_title: candidate.title,
      p_category: candidate.category,
      p_activity_type: candidate.activity_type,
      p_activity_date: candidate.activity_date || null,
      p_organization: candidate.organization || '',
      p_description: candidate.description,
      p_evidence_type: candidate.evidence_type,
    });
    check(confirmError);
  } catch (error) {
    await supabase.rpc('discard_experience_draft', { p_experience_id: experienceId });
    throw error;
  }
}

export async function editExperience(card: ExperienceCard) {
  const { error } = await supabase.rpc('update_confirmed_experience', {
    p_experience_id: card.id, p_expected_version: card.version ?? 1, p_title: card.title, p_category: card.category,
    p_activity_type: 'other', p_activity_date: card.date || null, p_organization: '', p_description: card.detail,
    p_evidence_type: card.evidenceName ? 'other' : 'text_only',
  });
  check(error);
}

export async function trashExperience(id: string) {
  const { error } = await supabase.rpc('trash_experience', { p_experience_id: id });
  check(error);
}

export async function createCrew(crew: Omit<Crew, 'id' | 'rank' | 'activityScore' | 'joined'>) {
  const { error } = await supabase.rpc('create_crew', { p_name: crew.name, p_description: crew.description, p_visibility: crew.visibility, p_capacity: crew.capacity, p_tags: crew.tags, p_next_activity: crew.nextActivity });
  check(error);
}

export async function toggleCrew(id: string) {
  const { error } = await supabase.rpc('toggle_crew_membership', { p_crew_id: id });
  check(error);
}

export async function createGoal(goal: Omit<Goal, 'id' | 'progress'>) {
  const clean = (list: Goal['required']) => list.map(({ label, source }) => ({ label, source: source ?? 'personal' }));
  const { error } = await supabase.rpc('create_goal', { p_title: goal.title, p_category: goal.category, p_target_date: goal.targetDate, p_required: clean(goal.required), p_optional: clean(goal.optional) });
  check(error);
}

export async function toggleGoal(goalId: string, itemId: string) {
  const { error } = await supabase.rpc('toggle_goal_item', { p_goal_id: goalId, p_item_id: itemId });
  check(error);
}
