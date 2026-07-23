import { createClient } from 'npm:@supabase/supabase-js@2';
import { getAnalysisProvider } from '../_shared/provider.ts';
import type { AnalysisProvider } from '../_shared/analysis-types.ts';

const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return json({ error: 'POST 요청만 지원합니다.' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const authorization = req.headers.get('authorization');
  if (!url || !anon || !service) return json({ error: 'Supabase 환경 변수가 없습니다.' }, 500);
  if (!authorization) return json({ error: '로그인이 필요합니다.' }, 401);
  const authClient = createClient(url, anon, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
  const { data: authData } = await authClient.auth.getUser();
  if (!authData.user) return json({ error: '유효한 로그인 세션이 아닙니다.' }, 401);
  const admin = createClient(url, service, { auth: { persistSession: false } });
  const provider = getAnalysisProvider();
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: '요청 JSON이 올바르지 않습니다.' }, 400); }
  const action = body.action;
  try {
    if (action === 'experience') return await analyzeExperience(admin, authData.user.id, String(body.experience_id || ''), provider);
    if (action === 'career') return await analyzeCareer(admin, authData.user.id, String(body.career || ''), provider);
    return json({ error: 'action은 experience 또는 career여야 합니다.' }, 400);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : '분석 처리에 실패했습니다.' }, 422);
  }
});

async function analyzeExperience(admin: ReturnType<typeof createClient>, userId: string, experienceId: string, provider: AnalysisProvider) {
  if (!/^[0-9a-f-]{36}$/i.test(experienceId)) return json({ error: 'experience_id가 올바르지 않습니다.' }, 400);
  const { data: experience, error } = await admin.from('experiences').select('id,user_id,title,source_text,description').eq('id', experienceId).eq('user_id', userId).single();
  if (error || !experience) return json({ error: '본인 소유의 경험을 찾을 수 없습니다.' }, 404);
  const job = await admin.from('ai_analysis_jobs').insert({ user_id: userId, job_type: 'experience', resource_id: experienceId, status: 'processing', provider: provider.name, model: provider.model, attempts: 1, started_at: new Date().toISOString(), input_snapshot: experience }).select('id').single();
  try {
    const result = await provider.analyzeExperience({ title: experience.title, sourceText: experience.source_text, description: experience.description });
    const analysisRow = { experience_id: experienceId, user_id: userId, summary: result.summary, expanded_description: result.expandedDescription, keywords: result.keywords, career_relevant: result.careerRelevant, career_relevance_reason: result.careerRelevanceReason, confidence: result.confidence, provider: provider.name, user_confirmed: false };
    const { error: analysisError } = await admin.from('experience_analyses').upsert(analysisRow);
    if (analysisError) throw analysisError;
    await admin.from('experience_competencies').delete().eq('experience_id', experienceId);
    const competencyRows = result.competencies.map((item) => ({ experience_id: experienceId, competency_code: item.code, score: item.score, reason: item.reason, confidence: item.confidence, source: provider.name === 'mock' ? 'rule' : 'ai' }));
    if (competencyRows.length) {
      const { error: competencyError } = await admin.from('experience_competencies').insert(competencyRows);
      if (competencyError) throw competencyError;
    }
    if (job.data) await admin.from('ai_analysis_jobs').update({ status: 'completed', output_snapshot: result, completed_at: new Date().toISOString() }).eq('id', job.data.id);
    return json({ analysis: result, provider: provider.name, requires_user_confirmation: true });
  } catch (caught) {
    if (job.data) await admin.from('ai_analysis_jobs').update({ status: 'failed', error_message: String(caught), completed_at: new Date().toISOString() }).eq('id', job.data.id);
    throw caught;
  }
}

async function analyzeCareer(admin: ReturnType<typeof createClient>, userId: string, career: string, provider: AnalysisProvider) {
  const value = career.replace(/\s+/g, ' ').trim();
  if (!value || value.length > 120) return json({ error: 'career는 1자 이상 120자 이하여야 합니다.' }, 400);
  const normalized = value.toLocaleLowerCase('ko-KR');
  const { data: cached } = await admin.from('career_profiles').select('id,normalized_name,display_name,summary,keywords,provider').eq('normalized_name', normalized).eq('active', true).maybeSingle();
  if (cached) {
    const { data: competencies } = await admin.from('career_competencies').select('competency_code,target_score,importance,reason').eq('career_profile_id', cached.id);
    await admin.from('user_career_targets').upsert({ user_id: userId, career_profile_id: cached.id, custom_label: value });
    await admin.from('profiles').update({ career_interest: value }).eq('user_id', userId);
    return json({ career_profile_id: cached.id, analysis: { ...cached, competencies: competencies || [] }, provider: cached.provider, cached: true });
  }
  const result = await provider.analyzeCareer({ career: value });
  const { data: profile, error: profileError } = await admin.from('career_profiles').upsert({ normalized_name: result.normalizedName, display_name: result.displayName, summary: result.summary, keywords: result.keywords, provider: provider.name }, { onConflict: 'normalized_name' }).select('id').single();
  if (profileError || !profile) throw profileError || new Error('진로 프로필을 저장하지 못했습니다.');
  await admin.from('career_competencies').delete().eq('career_profile_id', profile.id);
  const rows = result.competencies.map((item) => ({ career_profile_id: profile.id, competency_code: item.code, target_score: item.targetScore, importance: item.importance, reason: item.reason }));
  const { error: competencyError } = await admin.from('career_competencies').insert(rows);
  if (competencyError) throw competencyError;
  const { error: targetError } = await admin.from('user_career_targets').upsert({ user_id: userId, career_profile_id: profile.id, custom_label: value });
  if (targetError) throw targetError;
  await admin.from('profiles').update({ career_interest: value }).eq('user_id', userId);
  await admin.from('ai_analysis_jobs').insert({ user_id: userId, job_type: 'career', resource_id: profile.id, status: 'completed', provider: provider.name, model: provider.model, attempts: 1, input_snapshot: { career: value }, output_snapshot: result, started_at: new Date().toISOString(), completed_at: new Date().toISOString() });
  return json({ career_profile_id: profile.id, analysis: result, provider: provider.name, cached: false });
}
