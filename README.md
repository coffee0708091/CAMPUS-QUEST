# CAMPUS QUEST

대학생이 학습, 프로젝트, 커뮤니티, 놀이 및 진로 활동을 기록하고 개인 아카이브와 역량·진로 분석으로 연결하는 웹 애플리케이션입니다.

현재 제출용 프론트엔드는 별도의 데이터셋, 외부 API 또는 데이터베이스 연결 없이 실행할 수 있습니다. 샘플 데이터와 사용자가 입력한 데이터는 브라우저의 `localStorage`에 저장됩니다.

## 주요 기능

- 로컬 회원가입 및 로그인
- 대학 생활 경험 기록과 사진 첨부
- 경험별 개인 아카이브 목록, 상세, 수정 및 삭제
- 저장된 경험을 이용한 역량 시각화
- 목표 진로 대비 역량 비교와 활동 추천
- 업적, 랭킹 및 크루 UI

## 프로젝트 구조

```text
CAMPUS-QUEST/
├─ frontend/                  React + TypeScript + Vite 애플리케이션
│  ├─ public/                 정적 이미지
│  ├─ src/                    화면, 컴포넌트, 상태, 샘플 데이터와 스타일
│  ├─ package.json            실행 및 빌드 스크립트
│  └─ package-lock.json       고정된 npm 의존성 정보
├─ backend/                   선택 사항인 Supabase 백엔드
│  ├─ supabase/migrations/    DB 스키마, RPC, RLS와 Storage 정책
│  └─ supabase/functions/     경험 구조화 및 분석 Edge Functions
└─ README.md
```

## 1. 클린 환경 준비

### 필수 런타임과 도구

프론트엔드 단독 실행에는 다음 도구만 필요합니다.

- Node.js 20 LTS 이상
- Node.js와 함께 설치되는 npm
- 소스 코드를 내려받을 때 사용할 Git
- Chrome, Edge, Firefox 또는 Safari 최신 버전

설치 여부를 확인합니다.

```bash
node --version
npm --version
git --version
```

### Windows

다음 명령은 Windows 10/11의 PowerShell에서 실행합니다.

```powershell
winget install OpenJS.NodeJS.LTS
winget install Git.Git
```

설치가 끝나면 PowerShell을 새로 열고 버전 확인 명령을 실행합니다.

### macOS

[Homebrew](https://brew.sh/)가 설치되어 있다면 다음 명령을 사용합니다.

```bash
brew install node@20 git
```

### Ubuntu/Debian

배포판 패키지 또는 NodeSource를 통해 Node.js 20 LTS와 Git을 설치합니다. 아래는 NodeSource를 사용하는 예시입니다.

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg git
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
```

## 2. 소스 코드 준비

Git 저장소를 사용하는 경우:

```bash
git clone <REPOSITORY_URL>
cd CAMPUS-QUEST
```

압축 파일로 제출물을 받은 경우 압축을 푼 뒤 터미널에서 `CAMPUS-QUEST` 폴더로 이동합니다.

## 3. 의존성 클린 설치

프로젝트 루트에서 프론트엔드 폴더로 이동한 뒤, lock 파일에 기록된 버전 그대로 설치합니다.

```bash
cd frontend
npm ci
```

`npm ci`는 기존 `node_modules`가 없는 클린 환경을 기준으로 재현 가능한 설치를 수행합니다. 의존성을 변경하려는 개발 상황이 아니라면 `npm install`보다 `npm ci`를 권장합니다.

## 4. 로컬 개발 서버 실행

```bash
npm run dev
```

터미널에 표시된 주소를 브라우저에서 엽니다. Vite의 기본 주소는 일반적으로 다음과 같습니다.

```text
http://localhost:5173
```

다른 기기에서 접속할 수 있도록 네트워크에 노출해야 한다면 다음 명령을 사용합니다.

```bash
npm run dev -- --host
```

종료하려면 실행 중인 터미널에서 `Ctrl+C`를 누릅니다.

## 5. 로컬 시연 방법

이 단계에는 데이터셋이나 백엔드가 필요하지 않습니다.

1. 첫 화면에서 로컬 계정을 생성하고 로그인합니다.
2. 온보딩에서 프로필과 관심 진로를 입력합니다.
3. HOME 또는 ARCHIVE에서 경험을 기록합니다.
4. ARCHIVE에서 저장된 경험의 목록과 상세 내용을 확인합니다.
5. PATHWAYS의 PAST/FUTURE 탭에서 경험 기반 역량과 추천 활동을 확인합니다.

계정과 입력 데이터는 현재 브라우저의 `localStorage`에만 저장됩니다. 시크릿 창, 다른 브라우저 또는 다른 컴퓨터와 데이터가 공유되지 않습니다. 완전히 초기화하려면 브라우저 개발자 도구에서 해당 사이트의 로컬 저장소를 삭제합니다.

## 6. 검사 및 컴파일/빌드

### TypeScript 검사

```bash
npm run lint
```

이 프로젝트의 `lint` 스크립트는 TypeScript 타입 검사를 수행하며 파일을 생성하지 않습니다.

### 프로덕션 빌드

```bash
npm run build
```

이 명령은 TypeScript 프로젝트를 컴파일하고 Vite 프로덕션 번들을 생성합니다. 성공하면 결과물이 다음 폴더에 생성됩니다.

```text
frontend/dist/
```

### 빌드 결과 로컬 실행

```bash
npm run preview
```

터미널에 표시된 미리보기 주소를 브라우저에서 엽니다. Vite의 기본 미리보기 주소는 일반적으로 다음과 같습니다.

```text
http://localhost:4173
```

제출 전 권장 검증 순서는 다음과 같습니다.

```bash
npm ci
npm run lint
npm run build
npm run preview
```

## 7. 환경 변수

프론트엔드 단독 실행에는 환경 변수가 필요하지 않습니다.

향후 별도 API를 연결할 경우에만 `frontend/.env` 파일을 만들고 다음 값을 설정합니다.

```env
VITE_API_BASE_URL=http://localhost:3000/api
```

현재 화면은 `AppContext`, 로컬 샘플 데이터 및 `localStorage`를 사용하므로 위 값을 설정하지 않아도 정상 실행됩니다.

## 8. 선택 사항: Supabase 백엔드

`backend/`는 향후 실제 인증, PostgreSQL, 비공개 파일 저장소와 AI 분석을 연결하기 위한 Supabase 구현입니다. 제출용 로컬 프론트엔드 시연에는 실행하지 않아도 됩니다.

백엔드까지 실행하려면 다음 도구가 추가로 필요합니다.

- Docker Desktop 또는 Docker Engine
- Supabase CLI

백엔드 실행에 관한 상세 절차는 [`backend/README.md`](backend/README.md)를 참고합니다. 현재 `analysis-orchestrator`는 외부 AI API 대신 Mock Provider를 사용합니다.

## 9. 문제 해결

### `node` 또는 `npm` 명령을 찾을 수 없는 경우

Node.js 설치 후 터미널을 완전히 닫았다가 다시 엽니다. 계속 실패하면 Node.js 설치 경로가 운영체제의 `PATH`에 포함되어 있는지 확인합니다.

### Windows PowerShell에서 `npm.ps1` 실행이 차단되는 경우

PowerShell 실행 정책을 변경하지 않고 `npm` 대신 `npm.cmd`를 사용할 수 있습니다.

```powershell
npm.cmd ci
npm.cmd run dev
npm.cmd run lint
npm.cmd run build
```

### 의존성 설치가 실패하는 경우

Node.js 버전과 네트워크 연결을 확인한 뒤 `frontend` 폴더에서 다시 실행합니다.

```bash
npm cache verify
npm ci
```

### 포트가 이미 사용 중인 경우

다른 포트를 지정해 실행합니다.

```bash
npm run dev -- --port 5174
```

### 이전 시연 데이터가 남아 있는 경우

브라우저 개발자 도구의 Application/Storage 메뉴에서 `localhost`의 Local Storage를 삭제한 뒤 새로고침합니다.
