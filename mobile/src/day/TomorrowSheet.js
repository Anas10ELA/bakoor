import { useState } from "react";
import { Pressable, View } from "react-native";
import { t } from "@/lib/i18n";
import { formatDuration } from "./format";
import { initialPicks } from "@/lib/tomorrowPrep";
import Sheet from "../Sheet";
import { Check, Repeat2, Sunrise } from "../icons";
import { colors, radius } from "../theme";
import { Button, Row, Txt } from "../ui";
import { lang, styleSheet } from "../lang";

// «تجهيز الغد» (post-beta batch 2): what is left today moves to tomorrow and
// what repeats is added, picked already, so one tap prepares tomorrow.
export default function TomorrowSheet({ prep, onPrepare, onClose }) {
  const [picked, setPicked] = useState(() => initialPicks(prep));
  const toggle = (id) => setPicked((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const prepare = () => {
    onClose();
    onPrepare(picked);
  };
  return (
    <Sheet
      kicker={t(lang(), "prepKicker")}
      title={t(lang(), "prepTitle")}
      lead={t(lang(), "prepLead")}
      onClose={onClose}
      footer={<Button label={t(lang(), "prepAction", { count: picked.size })} onPress={prepare} disabled={!picked.size} icon={<Sunrise size={18} color={colors.dawnInk} />} />}
    >
      {prep.carry.length > 0 && <Txt size="meta" weight={700} color={colors.muted}>{t(lang(), "prepCarryGroup")}</Txt>}
      {prep.carry.map((item) => (
        <PickRow key={item.id} on={picked.has(item.id)} title={item.title} meta={item.duration ? formatDuration(item.duration) : t(lang(), "prepMoves")} onPress={() => toggle(item.id)} />
      ))}
      {prep.repeat.length > 0 && <Txt size="meta" weight={700} color={colors.muted}>{t(lang(), "prepRepeatGroup")}</Txt>}
      {prep.repeat.map((item) => (
        <PickRow key={item.id} on={picked.has(item.id)} title={item.title} meta={`${formatDuration(item.duration)}${item.routine ? ` · ${t(lang(), "prepRoutine")}` : ""}`} routine={item.routine} onPress={() => toggle(item.id)} />
      ))}
    </Sheet>
  );
}

// One task: a 48-high row, a square check at the start of the line.
function PickRow({ on, title, meta, routine = false, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${title}، ${meta}`} style={({ pressed }) => [styles.row, on && styles.rowOn, pressed && { opacity: 0.8 }]}>
      <View style={[styles.box, on && styles.boxOn]}>{on && <Check size={14} color={colors.dawnInk} />}</View>
      <View style={styles.flex}>
        <Txt weight={600} numberOfLines={2}>{title}</Txt>
        <Row style={{ gap: 4 }}>
          {routine && <Repeat2 size={13} color={colors.muted} />}
          <Txt size="meta" color={colors.muted}>{meta}</Txt>
        </Row>
      </View>
    </Pressable>
  );
}

const styles = styleSheet(() => ({
  flex: { flex: 1, gap: 2 },
  row: { minHeight: 56, flexDirection: "row-reverse", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface },
  rowOn: { borderColor: colors.gold, backgroundColor: colors.goldSoft },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: colors.hairline, alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: colors.dawnAction, borderColor: colors.dawnAction },
}));
