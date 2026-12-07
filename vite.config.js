import { defineConfig, loadEnv } from 'vite';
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

// The account platform (docs/website-move-plan.md): Base44 unless Vite is
// run with `--mode appwrite` or VITE_BACKEND=appwrite. The published site
// stays on Base44 until the switch day (W4).
export const accountClientFile = (backend) => (backend === 'appwrite' ? './src/api/accountClient.appwrite.js' : './src/api/accountClient.js');
const backendFor = (mode) => (mode === 'appwrite' ? 'appwrite' : loadEnv(mode, __dirname, 'VITE_').VITE_BACKEND);

export default defineConfig(({ mode }) => ({
  plugins: [react(), contentSecurityPolicy],
  // The build's date, sent with a feedback note to match a report to a release.
  define: { __BAKOOR_BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16)) },
  resolve: {
    // In order: the account client before the general '@' alias.
    alias: [
      { find: /^@\/api\/accountClient$/, replacement: path.resolve(__dirname, accountClientFile(backendFor(mode))) },
      { find: '@', replacement: path.resolve(__dirname, './src') },
    ],
  },
}));
