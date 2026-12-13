import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ command }) => ({
  base: '/',
  plugins: [tailwindcss(), react()],
  server: {
    port: 5173,
    host: true
  }
}));
