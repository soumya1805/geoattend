import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/auth': 'http://localhost:8008',
      '/users': 'http://localhost:8008',
      '/admin': 'http://localhost:8008',
      '/locations': 'http://localhost:8008',
      '/checkins': 'http://localhost:8008',
      '/tracking': 'http://localhost:8008',
      '/field-visits': 'http://localhost:8008',
      '/leaves': 'http://localhost:8008',
      '/notifications': 'http://localhost:8008',
      '/health': 'http://localhost:8008',
      '/ws': {
        target: 'ws://localhost:8008',
        ws: true,
      },
    },
  },
});
