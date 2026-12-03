import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: '0.0.0.0',
    port: 5173,
    headers: {
      'Permissions-Policy': 'bluetooth=*',
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    headers: {
      'Permissions-Policy': 'bluetooth=*',
    },
  },
});
