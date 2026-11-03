import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'node:path';

// Two entry points: the supervisor console (index.html) and the standalone field app (field.html).
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: { rollupOptions: { input: { console: resolve(__dirname, 'index.html'), field: resolve(__dirname, 'field.html') } } },
});
