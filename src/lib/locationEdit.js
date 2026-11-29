// The fields that decide the prayer times (AUDIT.md A-18). In «بصمة يومك»
// they can be saved on their own, and leaving the screen with them changed
// and unsaved asks first, so a typed city is never lost silently.
export const LOCATION_KEYS = ["city", "country", "location_source", "latitude", "longitude", "calculation_method"];

// Only for a saved profile: a first-time setup saves everything at its end.
export function locationChanged(form, preference, defaults = {}) {
  if (!preference?.onboarding_complete) return false;
  return LOCATION_KEYS.some((key) => String(form?.[key] ?? "") !== String(preference?.[key] ?? defaults[key] ?? ""));
}
