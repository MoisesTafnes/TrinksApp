import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/wpp-api': {
        target: 'http://localhost:3005',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/wpp-api/, ''),
      },
      '/ai-api': {
        target: 'http://localhost:3006',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/ai-api/, ''),
      },
    },
  },
});
