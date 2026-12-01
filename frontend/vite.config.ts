import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Saat development, /api dan /uploads diteruskan ke server PHP lokal (php -S 127.0.0.1:8000 dev/router.php).
export default defineConfig({
  plugins: [react()],
  base: '/',
  server: {
    host: true,
    proxy: {
      '/api': 'http://127.0.0.1:8000',
      '/uploads': 'http://127.0.0.1:8000',
    },
  },
  build: { outDir: 'dist', chunkSizeWarningLimit: 1200 },
});
