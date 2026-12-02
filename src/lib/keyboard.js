// Launch L3: the on-screen keyboard on phones. index.html asks Chrome on
// Android to shrink the page when the keyboard opens
// (interactive-widget=resizes-content), so a bottom sheet with a field rises
// above the keyboard instead of under it. While a field is being typed in and
// the visible height has dropped by more than KEYBOARD_GAP, <html> carries
// data-keyboard="open" and the floating bar and the add button step aside
// (src/spacing.css), so they never sit between the field and the keyboard.
export const KEYBOARD_GAP = 150;
const TYPING = new Set(["text", "search", "email", "url", "tel", "password", "number", "time", "date", "datetime-local", ""]);

export function keyboardOpen({ baseline, height, editing }) {
  return Boolean(editing && Number.isFinite(baseline) && Number.isFinite(height) && baseline - height > KEYBOARD_GAP);
}

export function isTypingField(element) {
  if (!element) return false;
  if (element.isContentEditable || element.tagName === "TEXTAREA") return true;
  return element.tagName === "INPUT" && TYPING.has(String(element.getAttribute("type") || "").toLowerCase());
}

export function watchKeyboard(win = typeof window === "undefined" ? null : window) {
  if (!win?.addEventListener || !win.document) return () => {};
  const root = win.document.documentElement;
  const heightNow = () => win.visualViewport?.height ?? win.innerHeight;
  let width = win.innerWidth;
  let baseline = heightNow();
  const update = () => {
    const height = heightNow();
    const editing = isTypingField(win.document.activeElement);
    // A turned phone, or no field in use: the current height is the full one.
    if (win.innerWidth !== width) { width = win.innerWidth; baseline = height; }
    if (!editing) baseline = height;
    if (keyboardOpen({ baseline, height, editing })) root.dataset.keyboard = "open";
    else delete root.dataset.keyboard;
  };
  const later = () => win.setTimeout(update, 60);
  win.visualViewport?.addEventListener("resize", update);
  win.addEventListener("resize", update);
  win.addEventListener("focusin", update);
  win.addEventListener("focusout", later);
  return () => {
    win.visualViewport?.removeEventListener("resize", update);
    win.removeEventListener("resize", update);
    win.removeEventListener("focusin", update);
    win.removeEventListener("focusout", later);
    delete root.dataset.keyboard;
  };
}
