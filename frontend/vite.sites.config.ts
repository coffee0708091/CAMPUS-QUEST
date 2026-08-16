import { cloudflare } from '@cloudflare/vite-plugin';
import { sites } from '@openai/sites-vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

function assertSitesEnvironment(mode: string) {
  const env = loadEnv(mode, '.', '');
  const supabaseUrl = env.VITE_SUPABASE_URL?.trim();
  const publishableKey = env.VITE_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !publishableKey) {
    throw new Error(
      'ChatGPT Sites 빌드에는 VITE_SUPABASE_URL과 VITE_SUPABASE_ANON_KEY가 필요합니다.',
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(supabaseUrl);
  } catch {
    throw new Error('VITE_SUPABASE_URL이 올바른 URL이 아닙니다.');
  }

  if (parsedUrl.protocol !== 'https:') {
    throw new Error('ChatGPT Sites 빌드의 VITE_SUPABASE_URL은 HTTPS여야 합니다.');
  }
  if (
    publishableKey === 'your-supabase-anon-key' ||
    publishableKey.length < 20 ||
    /\s/.test(publishableKey)
  ) {
    throw new Error('VITE_SUPABASE_ANON_KEY에 실제 Supabase publishable key를 설정해주세요.');
  }
}

export default defineConfig(({ mode }) => {
  assertSitesEnvironment(mode);

  return {
    plugins: [
      react(),
      sites(),
      ...cloudflare({
        viteEnvironment: { name: 'server' },
        config: {
          name: 'campus-quest-supabase',
          main: './worker/index.ts',
          compatibility_date: '2026-08-16',
          compatibility_flags: ['nodejs_compat'],
          assets: {
            binding: 'ASSETS',
            not_found_handling: 'single-page-application',
          },
        },
      }),
    ],
  };
});
