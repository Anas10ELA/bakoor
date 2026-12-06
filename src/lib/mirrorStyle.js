// The phone app's screens are drawn right to left on purpose (rows are
// "row-reverse", text is right-aligned), whatever the phone's own language.
// For English (letter S) each style is mirrored as it is read: what was on
// the right goes to the left. Pure, so it is tested in Node.

const SWAP_KEYS = [
  ["left", "right"],
  ["marginLeft", "marginRight"],
  ["paddingLeft", "paddingRight"],
  ["borderLeftWidth", "borderRightWidth"],
  ["borderLeftColor", "borderRightColor"],
  ["borderTopLeftRadius", "borderTopRightRadius"],
  ["borderBottomLeftRadius", "borderBottomRightRadius"],
];
const SWAP = Object.fromEntries(SWAP_KEYS.flatMap(([a, b]) => [[a, b], [b, a]]));
const FLIP_EDGE = { "flex-start": "flex-end", "flex-end": "flex-start" };
const FLIP_ROW = { row: "row-reverse", "row-reverse": "row" };
const FLIP_TEXT = { right: "left", left: "right" };

// One style object → its mirror image. Vertical things never change:
// alignItems only flips in a column (where it is horizontal), and
// justifyContent follows the row itself once the row is flipped.
export function mirrorStyle(style) {
  if (!style || typeof style !== "object" || Array.isArray(style)) return style;
  const out = {};
  const column = !style.flexDirection || style.flexDirection === "column" || style.flexDirection === "column-reverse";
  for (const [key, value] of Object.entries(style)) {
    if (key in SWAP) out[SWAP[key]] = value;
    else if (key === "flexDirection") out[key] = FLIP_ROW[value] || value;
    // Text that is left-to-right on purpose (a link, a code) keeps its side.
    else if (key === "textAlign") out[key] = style.writingDirection === "ltr" ? value : FLIP_TEXT[value] || value;
    else if (key === "writingDirection") out[key] = value === "rtl" ? "ltr" : value;
    else if (key === "alignItems" && column) out[key] = FLIP_EDGE[value] || value;
    else out[key] = value;
  }
  return out;
}

// A style sheet ({ name: style }) whose styles are mirrored when `mirrored()`
// is true at the moment they are read (render time), each computed once.
// The proxy wraps a copy: React Native may freeze the definition, and a
// proxy over a frozen object must answer with the frozen values.
export function directedSheet(definition, mirrored) {
  const flipped = {};
  return new Proxy({ ...definition }, {
    get(target, key) {
      const style = target[key];
      if (!mirrored() || typeof key !== "string" || !style || typeof style !== "object") return style;
      if (!(key in flipped)) flipped[key] = mirrorStyle(style);
      return flipped[key];
    },
  });
}
