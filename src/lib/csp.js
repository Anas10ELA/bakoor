// AUDIT.md A-16: the Content-Security-Policy of the published site (added to
// index.html at build time only, so the dev server's live reload still works).
// What it stops: scripts from any other site, and the page sending anything —
// the session token included — to a site that is not Bakoor's own, Base44's
// or the prayer-times service. Inline scripts stay allowed: Base44 adds its
// own to every page it serves (sign-out, consent, badge), and they change.
export const CSP_DIRECTIVES = {
  "default-src": ["'self'"],
  "script-src": ["'self'", "'unsafe-inline'", "https://*.base44.com", "https://*.base44.app"],
  "style-src": ["'self'", "'unsafe-inline'"],
  "img-src": ["'self'", "data:", "blob:", "https://*.base44.com", "https://*.base44.app"],
  "font-src": ["'self'", "data:"],
  "connect-src": ["'self'", "https://api.aladhan.com", "https://base44.app", "https://*.base44.app", "wss://base44.app", "wss://*.base44.app", "https://*.base44.com", "wss://*.base44.com"],
  "frame-src": ["'self'", "https://*.base44.com", "https://*.base44.app"],
  "worker-src": ["'self'"],
  "manifest-src": ["'self'"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'", "https://*.base44.com", "https://*.base44.app"],
};

export const CSP = Object.entries(CSP_DIRECTIVES).map(([name, values]) => `${name} ${values.join(" ")}`).join("; ");

export const cspMeta = () => `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`;
