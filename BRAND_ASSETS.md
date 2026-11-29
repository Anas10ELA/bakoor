# Approved Dawn Identity

The owner-approved source is `../Logo/هُوية بكور_ استمرارية الفجر.png`.
It is a raster identity board, not an editable vector master.

## Deliverables

- `public/brand/bakoor-dawn.png`: 512px square PNG, transparent outside the
  rounded app icon. Exported from the approved board without redrawing.
- `public/brand/bakoor-dawn.svg`: self-contained SVG embedding that PNG.
  This is **raster-backed**, not vector paths; it has the same resolution limits.
- `scripts/export-brand.mjs`: reproducible browser rendering/export script.

The source mark is approximately 436px wide. A 512px export does not create
new detail. A genuinely scalable SVG requires a separately reviewed vector
reconstruction or an original vector source. No AI-generated substitute was used.

## UI Application

`BakoorLogo` uses the PNG in the shell, auth/loading and focus views. The English
wordmark reads Bakoor; Arabic reads بكور. Browser and home-screen links use the
same icon. `brand-polish.css` uses daylight neutrals and charcoal night surfaces,
gold primary actions, restrained indigo accents, and independent semantic task
colors. The approved gradient stays inside the logo rather than filling the UI.

The LinkedIn presentation is a local preview. Public hosting and final launch
security checks are separate work; these assets do not imply either is complete.
