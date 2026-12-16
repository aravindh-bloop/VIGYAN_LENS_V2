import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// During development the app is served on :5173 and forwards /api (and the voice WebSocket) to the server.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    allowedHosts: true,
    proxy: { '/api': { target: process.env.API_TARGET || 'http://localhost:8080', changeOrigin: true, ws: true } },
  },
  build: { outDir: 'dist', target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 1500 },
});
