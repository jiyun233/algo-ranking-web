import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react(), tailwindcss()],
    /** 部署到子路径（如 GitHub Pages 的 /<repo>/）时通过 VITE_BASE_PATH 指定 */
    base: env.VITE_BASE_PATH || '/',
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          /** 默认对接远端后端，需要本地联调时用 VITE_PROXY_TARGET 覆盖 */
          target: env.VITE_PROXY_TARGET || 'https://algo-api.moeneko.cc',
          changeOrigin: true,
        },
      },
    },
    build: {
      outDir: 'dist',
    },
  };
});
