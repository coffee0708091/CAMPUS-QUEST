#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cd "$REPO_DIR/frontend"
npm ci
npm run lint
npm run typecheck
npm run test
npm run build

cd "$REPO_DIR"
deno fmt --check backend/supabase/functions backend/supabase/tests
deno lint backend/supabase/functions backend/supabase/tests
deno check --node-modules-dir=auto \
  backend/supabase/functions/organize-experience/index.ts \
  backend/supabase/functions/cleanup-storage-outbox/index.ts
deno test --allow-read --allow-env --node-modules-dir=auto \
  backend/supabase/functions/_shared/*_test.ts \
  backend/supabase/functions/organize-experience/queue_contract_test.ts \
  backend/supabase/tests/*.ts
