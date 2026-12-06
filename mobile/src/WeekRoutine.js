import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { WEEKDAY_NAMES, habitCount, weekdayOf } from "@/lib/blueprint";
import { localizeTitle, t } from "@/lib/i18n";
import { copyDayChanges, habitDaysList, weekDay, weekOrder } from "@/lib/weekRoutine";
import { Copy, Plus, Share2 } from "./icons";
import { colors, radius } from "./theme";
import { Button, Row, Txt } from "./ui";
import { lang, styleSheet } from "./lang";

// «أسبوعي» (the website's WeeklyRoutine): the week day by day. Each day shows
// the habits that repeat on it, by prayer; a day can get its own habit, be
// copied to other days, or be shared, and so can the whole week. The habits'
// own days (repeat_days) stay the single source.
const names = WEEKDAY_NAMES.ar;
const ORDER = weekOrder(6);

export default function WeekRoutine({ habits, today, onAddForDay, onSaveChanges, onShare }) {
  const todayDay = weekdayOf(today);
  const [day, setDay] = useState(todayDay);
  const [copyOpen, setCopyOpen] = useState(false);
  const [targets, setTargets] = useState([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const shown = weekDay(habits, day);
  const anyActive = habits.some((habit) => habit.active !== false);

  const choose = (value) => { setDay(value); setCopyOpen(false); setTargets([]); setNotice(null); };
  const copy = async () => {
    if (!targets.length) return;
    setBusy(true);
    setNotice(null);
    try {
      const changes = copyDayChanges(habits, day, targets);
      await onSaveChanges(changes);
      const list = ORDER.filter((value) => targets.includes(value)).map((value) => names[value]).join(t(lang(), "listComma"));
      setNotice({ text: changes.length ? t(lang(), "weekCopied", { day: names[day], targets: list }) : t(lang(), "weekCopyNothing") });
      setCopyOpen(false);
      setTargets([]);
    } catch {
      setNotice({ text: t(lang(), "weekCopyError"), error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <Row style={styles.track} accessibilityRole="tablist" accessibilityLabel={t(lang(), "habitsViewWeek")}>
        {ORDER.map((value) => {
          const count = weekDay(habits, value).habits.length;
          const on = value === day;
          return (
            <Pressable
              key={value}
              onPress={() => choose(value)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${names[value]}${t(lang(), "listComma")}${count ? habitCount(count, lang()) : t(lang(), "weekNoHabits")}`}
              style={[styles.day, on && styles.dayOn, !on && !count && { opacity: 0.6 }]}
            >
              <Txt weight={on ? 700 : 600} align="center" color={on ? colors.dawnInk : count ? colors.ink : colors.muted}>{t(lang(), `weekday_${value}`)}</Txt>
              {value === todayDay && <View style={[styles.today, on && { backgroundColor: colors.dawnInk }]} />}
            </Pressable>
          );
        })}
      </Row>

      <View style={{ gap: 2 }}>
        <Txt size="primary" weight={700} accessibilityRole="header">{t(lang(), "weekRoutineTitle", { day: names[day] })}</Txt>
        <Txt size="meta" color={colors.muted}>{shown.habits.length ? t(lang(), "weekRoutineCount", { items: habitCount(shown.habits.length, lang()), minutes: shown.minutes }) : t(lang(), "weekRoutineEmpty", { day: names[day] })}</Txt>
      </View>

      {shown.groups.length > 0 && (
        <View style={styles.card}>
          {shown.groups.map((group, groupIndex) => (
            <View key={group.anchor} style={[{ gap: 4 }, groupIndex > 0 && styles.groupLine]}>
              <Txt size="meta" weight={700} color={colors.goldText}>{t(lang(), `habitAnchor_${group.anchor}`)}</Txt>
              {group.habits.map((habit) => {
                const days = habitDaysList(habit, ORDER);
                return (
                  <View key={habit.id} style={styles.habit}>
                    <Txt weight={600}>{localizeTitle(habit.title, lang())}</Txt>
                    <Txt size="meta" color={colors.muted}>{`${t(lang(), "zaidMinutes", { value: habit.duration_minutes || 0 })} · ${days ? days.map((value) => names[value]).join(t(lang(), "listComma")) : t(lang(), "weekEveryDay")}`}</Txt>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      )}

      <View style={{ gap: 8 }}>
        <Button kind="secondary" label={t(lang(), "weekAddForDay", { day: names[day] })} onPress={() => onAddForDay(day)} icon={<Plus size={17} color={colors.indigo} />} />
        <Button kind="secondary" label={t(lang(), "weekCopy")} onPress={() => { setCopyOpen((open) => !open); setNotice(null); }} disabled={!shown.habits.length} icon={<Copy size={17} color={colors.indigo} />} />
      </View>
      {copyOpen && (
        <View style={styles.copy}>
          <Txt size="meta" color={colors.muted}>{t(lang(), "weekCopyHint", { day: names[day] })}</Txt>
          <View style={styles.chips} accessibilityLabel={t(lang(), "weekCopy")}>
            {ORDER.filter((value) => value !== day).map((value) => {
              const on = targets.includes(value);
              return (
                <Pressable key={value} onPress={() => setTargets((current) => (on ? current.filter((d) => d !== value) : [...current, value]))} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={names[value]} style={[styles.chip, on && styles.chipOn]}>
                  <Txt size="meta" weight={on ? 700 : 600} color={on ? colors.indigo : colors.ink}>{names[value]}</Txt>
                </Pressable>
              );
            })}
          </View>
          <Button label={t(lang(), "weekCopyAction", { count: targets.length })} onPress={copy} busy={busy} disabled={!targets.length} icon={<Copy size={17} color={colors.dawnInk} />} />
        </View>
      )}
      {notice && <Txt size="meta" color={notice.error ? colors.coral : colors.green} accessibilityLiveRegion="polite">{notice.text}</Txt>}

      {anyActive && (
        <View>
          <Button kind="text" label={t(lang(), "weekShareDay", { day: names[day] })} onPress={() => onShare(day)} disabled={!shown.habits.length} icon={<Share2 size={16} color={colors.indigo} />} />
          <Button kind="text" label={t(lang(), "weekShareWeek")} onPress={() => onShare(null)} icon={<Share2 size={16} color={colors.indigo} />} />
        </View>
      )}
    </View>
  );
}

const styles = styleSheet({
  flex: { flex: 1 },
  // The website's day track (src/spacing.css .week-routine-days): the chosen
  // day a gold pill, today a short gold line, an empty day dimmed.
  track: { gap: 2, padding: 4, borderRadius: 999, backgroundColor: "rgba(217,222,228,0.45)" },
  day: { flex: 1, minHeight: 48, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  dayOn: { backgroundColor: colors.gold, shadowColor: "#0b132b", shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  today: { position: "absolute", bottom: 6, width: 16, height: 2, borderRadius: 2, backgroundColor: colors.gold },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 12, borderWidth: 1, borderColor: colors.hairline },
  groupLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline, paddingTop: 12 },
  habit: { minHeight: 56, justifyContent: "center", gap: 0, paddingVertical: 4 },
  copy: { gap: 10, padding: 12, borderRadius: radius.control, backgroundColor: colors.indigoSoft },
  chips: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 48, paddingHorizontal: 12, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  chipOn: { borderColor: colors.indigo, backgroundColor: colors.surface },
});
