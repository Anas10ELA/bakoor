import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { cspMeta } from './src/lib/csp.js';

// AUDIT.md A-16: the published page carries the CSP (src/lib/csp.js) right after
// <meta charset>; the dev server does not (its live reload would be blocked).
const contentSecurityPolicy = {
  name: 'bakoor-csp',
  apply: 'build',
  // After <meta charset>, which must stay within the first 1024 bytes.
  transformIndexHtml: (html) => html.replace(/<meta charset="UTF-8" \/>/, (charset) => `${charset}
    ${cspMeta()}`),
};

export default defineConfig({
  plugins: [react(), contentSecurityPolicy],
  // The build's date, sent with a feedback note to match a report to a release.
  define: { __BAKOOR_BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16)) },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
