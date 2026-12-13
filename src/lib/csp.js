// AUDIT.md A-16: the Content-Security-Policy of the published site (added to
// index.html at build time only, so the dev server's live reload still works).
// What it stops: scripts from any other site, and the page sending anything —
// the session included — to a site that is not Bakoor's own, Appwrite's
// Frankfurt endpoint (the phone app's) or the prayer-times service. Nothing
// adds scripts to the page, so inline scripts are allowed only by the hash
// of each one in index.html (vite.config.js computes them).
export const APPWRITE_ORIGIN = "https://fra.cloud.appwrite.io";
export const CSP_DIRECTIVES = {
  "default-src": ["'self'"],
  "script-src": ["'self'"],
  "style-src": ["'self'", "'unsafe-inline'"],
  "img-src": ["'self'", "data:", "blob:"],
  "font-src": ["'self'", "data:"],
  "connect-src": ["'self'", "https://api.aladhan.com", APPWRITE_ORIGIN],
  "frame-src": ["'none'"],
  "worker-src": ["'self'"],
  "manifest-src": ["'self'"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'"],
};

const policy = (directives) => Object.entries(directives).map(([name, values]) => `${name} ${values.join(" ")}`).join("; ");

export function cspFor(scriptHashes = []) {
  const hashes = scriptHashes.map((hash) => `'sha256-${hash}'`);
  return policy({ ...CSP_DIRECTIVES, "script-src": [...CSP_DIRECTIVES["script-src"], ...hashes] });
}

export const cspMeta = (scriptHashes) => `<meta http-equiv="Content-Security-Policy" content="${cspFor(scriptHashes)}" />`;
