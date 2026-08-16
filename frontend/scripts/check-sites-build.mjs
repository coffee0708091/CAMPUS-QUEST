import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const required = [
  '../dist/server/index.js',
  '../dist/server/wrangler.json',
  '../dist/client/index.html',
  '../dist/.openai/hosting.json',
];

for (const relativePath of required) {
  await access(fileURLToPath(new URL(relativePath, import.meta.url)));
}

const hosting = JSON.parse(
  await readFile(fileURLToPath(new URL('../dist/.openai/hosting.json', import.meta.url)), 'utf8'),
);
assert.equal(
  typeof hosting.project_id,
  'string',
  'Sites project_id가 배포 산출물에 포함되어야 합니다.',
);
assert(hosting.project_id.length > 0, 'Sites project_id가 비어 있습니다.');

const worker = JSON.parse(
  await readFile(fileURLToPath(new URL('../dist/server/wrangler.json', import.meta.url)), 'utf8'),
);
assert.equal(
  worker.assets?.not_found_handling,
  'single-page-application',
  'Sites 배포는 SPA fallback을 사용해야 합니다.',
);

console.log('sites-build-check: Worker, SPA assets, hosting metadata 확인');
