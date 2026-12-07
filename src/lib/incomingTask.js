// «الإضافة من أي مكان» in the phone app (letter W): a task that comes from
// outside the day screen — the app icon's shortcuts (bakoor://add, and
// bakoor://add?voice=1 to start listening), or text shared to Bakoor from
// another app. It only fills the add form: nothing is saved until the
// person taps «أضف». No browser or React Native API here.

// The add forms' title limit (GapSheet's maxLength).
export const INCOMING_TITLE_MAX = 80;

// Shared text as one line of a task title: control characters and line
// breaks become spaces, runs of spaces one, cut at a word near the limit.
export function cleanSharedText(text, max = INCOMING_TITLE_MAX) {
  const flat = String(text ?? "").replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  let cut = flat.slice(0, max);
  // Never half of an emoji (a surrogate pair cut in two).
  if (/[\ud800-\udbff]$/.test(cut)) cut = cut.slice(0, -1);
  const space = cut.lastIndexOf(" ");
  return (space >= max * 0.6 ? cut.slice(0, space) : cut).trim();
}

// bakoor://add (or bakoor:///add) from a shortcut. Only `voice=1` is read:
// a link cannot put words in the form, only text the person shared can.
export function incomingFromUrl(url) {
  const match = /^bakoor:\/\/\/?add\/?(?:\?([^#]*))?(?:#.*)?$/i.exec(String(url || ""));
  if (!match) return null;
  const voice = (match[1] || "").split("&").some((pair) => pair === "voice=1");
  return { text: "", voice, source: "shortcut" };
}

// What another app shared (expo-share-intent: `text`, or `webUrl`).
export function incomingFromShare(share) {
  const text = cleanSharedText(share?.text || share?.webUrl || "");
  return text ? { text, voice: false, source: "share" } : null;
}

// Where it lands in «يومي»: the add form before the day is approved; after,
// the next free time (the floating «+»'s sheet); with no free time left,
// tomorrow's day once, then a message.
export function incomingPlacement({ approved, hasGap, triedTomorrow = false }) {
  if (!approved) return "compose";
  if (hasGap) return "gap";
  return triedTomorrow ? "none" : "tomorrow";
}
