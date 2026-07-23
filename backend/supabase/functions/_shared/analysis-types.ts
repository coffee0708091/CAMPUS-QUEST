export type CompetencyCode = job_knowledge | problem_solving | communication | collaboration | planning | execution | analysis | leadership | creativity | self_direction | portfolio;
export type CompetencyScore = { code: CompetencyCode; score: number; reason: string; confidence: number };
export type ExperienceAnalysis = { summary: string; expandedDescription: string; keywords: string[]; careerRelevant: boolean; careerRelevanceReason: string; confidence: number; competencies: CompetencyScore[] };
export type CareerAnalysis = { normalizedName: string; displayName: string; summary: string; keywords: string[]; competencies: Array<{ code: CompetencyCode; targetScore: number; importance: low | medium | high; reason: string }> };
export interface AnalysisProvider {
  readonly name: string;
  readonly model: string | null;
  analyzeExperience(input: { title?: string | null; sourceText: string; description?: string | null }): Promise<ExperienceAnalysis>;
  analyzeCareer(input: { career: string }): Promise<CareerAnalysis>;
}
