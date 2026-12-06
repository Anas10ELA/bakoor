import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./aliasHooks.mjs", import.meta.url);
const { directedSheet, mirrorStyle } = await import("../src/lib/mirrorStyle.js");

test("English mirrors what is horizontal and keeps what is vertical", () => {
  assert.deepEqual(
    mirrorStyle({ flexDirection: "row-reverse", alignItems: "flex-start", justifyContent: "space-between", paddingRight: 16, paddingLeft: 4, marginRight: "auto", right: 0, top: 8 }),
    { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", paddingLeft: 16, paddingRight: 4, marginLeft: "auto", left: 0, top: 8 },
  );
  // In a column, alignItems is the horizontal one.
  assert.deepEqual(mirrorStyle({ gap: 8, alignItems: "flex-end" }), { gap: 8, alignItems: "flex-start" });
  assert.deepEqual(mirrorStyle({ textAlign: "right", writingDirection: "rtl" }), { textAlign: "left", writingDirection: "ltr" });
  // Numbers keep their own direction; centred stays centred.
  assert.deepEqual(mirrorStyle({ textAlign: "center", writingDirection: "ltr" }), { textAlign: "center", writingDirection: "ltr" });
  assert.deepEqual(mirrorStyle({ textAlign: "left", writingDirection: "ltr" }), { textAlign: "left", writingDirection: "ltr" }, "a link stays left");
  assert.deepEqual(mirrorStyle({ borderTopLeftRadius: 20, borderTopRightRadius: 4, borderLeftWidth: 3 }), { borderTopRightRadius: 20, borderTopLeftRadius: 4, borderRightWidth: 3 });
  assert.equal(mirrorStyle(null), null);
});

test("a sheet answers in the language of the moment it is read", () => {
  let english = false;
  const styles = directedSheet({ row: { flexDirection: "row-reverse", gap: 8 }, flex: { flex: 1 } }, () => english);
  assert.equal(styles.row.flexDirection, "row-reverse");
  english = true;
  assert.equal(styles.row.flexDirection, "row");
  assert.equal(styles.row, styles.row, "computed once");
  assert.deepEqual(styles.flex, { flex: 1 });
  english = false;
  assert.equal(styles.row.flexDirection, "row-reverse");
  // A frozen sheet (React Native in development) still mirrors.
  const frozen = directedSheet(Object.freeze({ row: Object.freeze({ flexDirection: "row-reverse" }) }), () => true);
  assert.equal(frozen.row.flexDirection, "row");
});
