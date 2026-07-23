import type { AnalysisProvider, CareerAnalysis, CompetencyCode, ExperienceAnalysis } from './analysis-types.ts';

const rules: Array<[RegExp, CompetencyCode]> = [
  [/기획|계획/, 'planning'], [/협업|팀|역할/, 'collaboration'],
  [/발표|소통/, 'communication'], [/문제|해결|개선/, 'problem_solving'],
  [/운영|실행|개발/, 'execution'], [/분석|연구/, 'analysis'],
  [/리더|주도/, 'leadership'], [/전공|직무|인턴/, 'job_knowledge'],
  [/결과물|성과/, 'portfolio'],
];

export class MockAnalysisProvider implements AnalysisProvider {
  readonly name = 'mock';
  readonly model = null;
  async analyzeExperience(input: { title?: string | null; sourceText: string; description?: string | null }): Promise<ExperienceAnalysis> {
    const text = [input.title, input.sourceText, input.description].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    const found = rules.filter((item) => item[0].test(text)).map((item) => item[1]);
    const codes: CompetencyCode[] = found.length ? found : ['self_direction'];
    const base = text || '경험 내용을 추가로 확인해야 합니다.';
    return {
      summary: base.slice(0, 180),
      expandedDescription: (base + ' 수행한 역할과 배운 점은 사용자가 최종 확인합니다.').slice(0, 1200),
      keywords: Array.from(new Set(codes)).slice(0, 6),
      careerRelevant: found.length > 0,
      careerRelevanceReason: found.length ? '업무에 활용 가능한 역량 신호가 있습니다.' : '업무역량 연결 근거를 추가로 확인해야 합니다.',
      confidence: 0.55,
      competencies: Array.from(new Set(codes)).slice(0, 5).map((code, index) => ({ code, score: 10 - index, reason: code + ' 관련 행동 신호가 있습니다.', confidence: 0.55 })),
    };
  }
  async analyzeCareer(input: { career: string }): Promise<CareerAnalysis> {
    const name = input.career.replace(/\s+/g, ' ').trim();
    const codes: CompetencyCode[] = /개발|데이터|IT/.test(name)
      ? ['job_knowledge', 'problem_solving', 'analysis', 'execution', 'collaboration', 'portfolio']
      : ['planning', 'communication', 'problem_solving', 'collaboration', 'self_direction', 'portfolio'];
    return {
      normalizedName: name.toLocaleLowerCase('ko-KR'),
      displayName: name,
      summary: name + ' 진로의 Mock 역량 프로필입니다.',
      keywords: codes,
      competencies: codes.map((code, index) => ({
        code,
        targetScore: 88 - index * 3,
        importance: index < 3 ? 'high' : 'medium',
        reason: name + ' 업무의 기본 역량입니다.',
      })),
    };
  }
}

export const getAnalysisProvider = (): AnalysisProvider => new MockAnalysisProvider();
