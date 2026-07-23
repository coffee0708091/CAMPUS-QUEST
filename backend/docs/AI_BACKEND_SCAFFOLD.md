# CAMPUS QUEST AI 백엔드 틀

## 현재 범위

실제 AI API는 연결하지 않았다. analysis-orchestrator는 규칙 기반 Mock Provider를 사용하며 인증, 소유권 확인, 분석 이력, 역량 및 진로 데이터 저장 흐름을 검증한다.

## 데이터 구성

- competencies: 표준 역량 사전
- experience_analyses: 경험 요약, 확장 설명, 업무 관련 여부
- experience_competencies: 경험별 역량과 0~10 점수
- career_profiles: 정규화한 진로 분석 캐시
- career_competencies: 진로별 필요 역량과 목표 점수
- user_career_targets: 사용자가 선택한 진로
- activity_recommendations: 부족 역량 기반 추천 활동
- ai_analysis_jobs: 분석 상태, 입출력, 버전과 오류 이력

## 분석 요청

경험 분석은 action 값 experience와 experience_id를 전달한다. 진로 분석은 action 값 career와 career 문자열을 전달한다. 두 요청 모두 POST /functions/v1/analysis-orchestrator와 로그인 Access Token을 사용한다.

## 실제 AI 연결 지점

backend/supabase/functions/_shared/provider.ts의 getAnalysisProvider 함수가 교체 지점이다. 실제 Provider도 AnalysisProvider 타입을 만족하고 표준 역량 코드만 반환해야 한다. API 키는 Edge Function 환경변수에만 저장한다.

## 점수 원칙

- AI는 경험별 역량 후보와 점수를 제안한다.
- 사용자는 AI가 만든 문장과 역량을 최종 확인한다.
- 누적 점수, 업적, 랭킹과 FIT는 저장된 점수로 서버가 계산한다.
- PATHWAYS 조회 시 AI를 다시 호출하지 않는다.
- 동일 진로 분석은 캐시해서 재사용한다.

## 다음 단계

1. 신규 마이그레이션 적용
2. 경험 생성 후 experience action 연결
3. AI 결과 확인 및 수정 UI 연결
4. 진로 설정 시 career action 연결
5. 누적 역량 집계와 추천 생성 로직 추가
6. 검증 후 실제 AI Provider 연결
