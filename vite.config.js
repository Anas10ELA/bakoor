import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { createHash } from 'crypto';
import { cspMeta } from './src/lib/csp.js';

// The hash of each inline script, for a CSP without 'unsafe-inline'. The
// browser hashes the text as parsed, with every line ending as "\n".
export const inlineScriptHashes = (html) => [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((match) => createHash('sha256').update(match[1].replace(/\r\n?/g, '\n')).digest('base64'));

// AUDIT.md A-16: the published page carries the CSP (src/lib/csp.js) right after
// <meta charset>; the dev server does not (its live reload would be blocked).
const contentSecurityPolicy = {
  name: 'bakoor-csp',
  apply: 'build',
  // After <meta charset>, which must stay within the first 1024 bytes.
  transformIndexHtml: (html) => html.replace(/<meta charset="UTF-8" \/>/, (charset) => `${charset}
    ${cspMeta(inlineScriptHashes(html))}`),
};

export default defineConfig(() => ({
  plugins: [react(), contentSecurityPolicy],
  // The build's date, sent with a feedback note to match a report to a release.
  define: { __BAKOOR_BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16)) },
  resolve: {
    alias: [{ find: '@', replacement: path.resolve(__dirname, './src') }],
  },
}));
