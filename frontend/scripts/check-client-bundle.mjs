import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const bundleDir = fileURLToPath(new URL('../dist/', import.meta.url));
const forbidden = [
  { name: 'Supabase service-role environment variable', pattern: /SUPABASE_SERVICE_ROLE_KEY/i },
  { name: 'CI service-role environment variable', pattern: /CQ_SUPABASE_SERVICE_ROLE_KEY/i },
  { name: 'Supabase secret key', pattern: /\bsb_secret_[A-Za-z0-9_-]{20,}/ },
  { name: 'OpenAI environment variable', pattern: /OPENAI_API_KEY/i },
  { name: 'OpenAI secret key', pattern: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}/ },
];
const jwtPattern = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g;
const textExtensions = new Set(['.html', '.js', '.css', '.map', '.json', '.txt']);

async function filesUnder(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await filesUnder(path));
    else if (textExtensions.has(extname(entry.name))) files.push(path);
  }
  return files;
}

const files = await filesUnder(bundleDir);
assert(files.length > 0, '프로덕션 번들이 없습니다. 먼저 npm run build를 실행하세요.');

for (const file of files) {
  const source = await readFile(file, 'utf8');
  for (const check of forbidden) {
    assert(
      !check.pattern.test(source),
      `${relative(bundleDir, file)}에 ${check.name} 흔적이 있습니다.`,
    );
  }
  for (const token of source.match(jwtPattern) ?? []) {
    let payload;
    try {
      payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    } catch {
      continue;
    }
    assert(
      payload.role !== 'service_role',
      `${relative(bundleDir, file)}에 Supabase service-role JWT가 있습니다.`,
    );
  }
}

console.log(`client-bundle-check: ${files.length}개 파일에서 서버 비밀키 흔적 없음`);
