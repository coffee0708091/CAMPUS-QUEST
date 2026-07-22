import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 배포 경로가 서브디렉터리라면 base 옵션을 추가하세요.
// 예: defineConfig({ base: '/cq/', plugins: [react()] })
export default defineConfig({
  plugins: [react()],
});
