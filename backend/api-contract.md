# Draft API Contract

> 프론트엔드 구현을 기준으로 정리한 초안입니다. 실제 백엔드 설계 시 인증·권한·파일 저장 정책을 함께 확정해야 합니다.

> 현재 구현된 Supabase MVP 계약은 `./docs/backend-mvp-design.md`와 `./supabase/`를 기준으로 합니다. 아래 REST 경로는 초기 프론트엔드 초안의 참고 목록이며 아직 구현된 엔드포인트가 아닙니다.

## Profile

- `GET /api/me`
- `PUT /api/me`

## Experience Cards

- `GET /api/experiences`
- `POST /api/experiences`
- `PATCH /api/experiences/:id`
- `DELETE /api/experiences/:id`
- `POST /api/experiences/:id/evidence`
- `POST /api/experiences/ai-summary`

## Achievement Cards

- `GET /api/achievements`
- `GET /api/achievements/:id`

업적은 서버에서 규칙 엔진으로 계산하는 방식을 권장합니다. 초기에는 프론트엔드 규칙과 동일하게 시작하고, 운영 데이터가 쌓이면 서버 규칙으로 이전합니다.

## Crews

- `GET /api/crews`
- `POST /api/crews`
- `POST /api/crews/:id/join`
- `POST /api/crews/:id/activities/suggestions`
- `GET /api/crews/ranking`

## Goals / Guide

- `GET /api/goals`
- `POST /api/goals`
- `PATCH /api/goals/:id`
- `POST /api/guides/recommend`

## Files

실제 서비스에서는 이미지·PDF·자격증 증빙 파일을 객체 스토리지에 저장하고, DB에는 메타데이터와 접근 권한만 보관하는 구성을 권장합니다.

## Mock AI Analysis Scaffold

- `POST /functions/v1/analysis-orchestrator`
  - experience action: 경험 요약, 업무 관련성, 표준 역량 저장
  - career action: 진로 프로필 캐시와 필요 역량 저장

현재는 외부 AI API를 호출하지 않는다. 상세 설계는 `./docs/AI_BACKEND_SCAFFOLD.md`를 따른다.
