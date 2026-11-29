import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  // The build's date, sent with a feedback note to match a report to a release.
  define: { __BAKOOR_BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16)) },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
