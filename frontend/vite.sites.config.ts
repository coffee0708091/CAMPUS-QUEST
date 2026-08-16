import { cloudflare } from '@cloudflare/vite-plugin';
import { sites } from '@openai/sites-vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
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
});
