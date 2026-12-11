import { useState } from "react";
import { Pressable, View } from "react-native";
import { t } from "@/lib/i18n";
import { PRAYER_KEYS, canOpenDay, dayCell, earliestWeekOffset, monthTitle, prayerDay, readCalendar, stripDates, weekStartsOn, writeCalendar } from "@/lib/weekStrip";
import { CalendarDays } from "./icons";
import { ChevronBack, ChevronForward } from "./directionIcons";
import { weekStore } from "./useDay";
import { colors } from "./theme";
import { Row, Txt } from "./ui";
import { lang, styleSheet } from "./lang";

// The week at a glance (the website's WeekStrip): seven days, the chosen one
// in a gold capsule, today with a ring, five prayer dots under each day.
// The title switches between Gregorian and Hijri. Today and tomorrow open
// to plan; the past two weeks open to put right what was forgotten
// (post-beta batch 1), with arrows to the weeks before.
export default function WeekStrip({ userId, today, tomorrow, selected, onSelect }) {
  const [calendar, setCalendar] = useState(() => readCalendar(weekStore));
  const startsOn = weekStartsOn(lang());
  const [offset, setOffset] = useState(0);
  const earliest = earliestWeekOffset(today, tomorrow, startsOn);
  const dates = stripDates(today, tomorrow, offset, startsOn);
  const hijri = calendar === "hijri";
  const switchCalendar = () => {
    const next = hijri ? "gregorian" : "hijri";
    setCalendar(next);
    writeCalendar(next, weekStore);
  };

  return (
    <View style={styles.strip} accessibilityLabel={t(lang(), "weekStripLabel")}>
      <Row style={styles.titleRow}>
        <WeekArrow label={t(lang(), "weekEarlier")} disabled={offset <= earliest} onPress={() => setOffset((value) => Math.max(earliest, value - 1))} Icon={ChevronBack} />
        <Pressable onPress={switchCalendar} accessibilityRole="button" accessibilityLabel={t(lang(), hijri ? "weekStripToGregorian" : "weekStripToHijri")} style={styles.title}>
          <CalendarDays size={20} color={colors.gold} />
          <Txt weight={700} align="center">{monthTitle(dates, lang(), calendar)}</Txt>
          <View style={styles.chip}><Txt size="meta" weight={600} align="center" color={colors.indigo}>{t(lang(), hijri ? "calendarHijri" : "calendarGregorian")}</Txt></View>
        </Pressable>
        <WeekArrow label={t(lang(), "weekLater")} disabled={offset >= 0} onPress={() => setOffset((value) => Math.min(0, value + 1))} Icon={ChevronForward} />
      </Row>
      <Row style={styles.days}>
        {dates.map((date) => {
          const { weekday, day } = dayCell(date, lang(), calendar);
          const done = prayerDay(weekStore, userId, date) || [];
          const canOpen = canOpenDay(date, today, tomorrow);
          const isSelected = date === selected;
          const isToday = date === today;
          const label = [`${weekday} ${day}`, isToday ? t(lang(), "today") : date === tomorrow ? t(lang(), "tomorrow") : ""].filter(Boolean).join(t(lang(), "listComma"));
          return (
            <Pressable
              key={date}
              onPress={() => { if (canOpen && !isSelected) onSelect(date); }}
              disabled={!canOpen}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected, disabled: !canOpen }}
              accessibilityLabel={label}
              style={[styles.day, isSelected && styles.daySelected, date < today && styles.dayPast]}
            >
              <Txt size="meta" weight={700} align="center" color={isSelected ? colors.dawnInk : colors.muted}>{weekday}</Txt>
              <View style={[styles.number, isSelected ? styles.numberSelected : isToday ? styles.numberToday : null]}>
                <Txt weight={700} align="center" color={colors.ink} style={styles.numberText}>{day}</Txt>
              </View>
              <Row style={styles.dots}>
                {PRAYER_KEYS.map((key) => <View key={key} style={[styles.dot, done.includes(key) && styles.dotDone]} />)}
              </Row>
            </Pressable>
          );
        })}
      </Row>
    </View>
  );
}

// Earlier / later week: 48×48, faded when there is no week that way.
function WeekArrow({ label, disabled, onPress, Icon }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} style={[styles.arrow, disabled && styles.arrowOff]}>
      <Icon size={20} color={colors.indigo} />
    </Pressable>
  );
}

const styles = styleSheet(() => ({
  strip: { gap: 0 },
  titleRow: { justifyContent: "space-between", alignItems: "center" },
  arrow: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  arrowOff: { opacity: 0.3 },
  title: { alignSelf: "center", height: 48, flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingHorizontal: 12, borderRadius: 24 },
  chip: { backgroundColor: colors.indigoSoft, borderRadius: 12, paddingHorizontal: 8, height: 24, justifyContent: "center" },
  days: { justifyContent: "space-between" },
  day: { width: 46, height: 88, borderRadius: 28, paddingVertical: 8, alignItems: "center", gap: 4 },
  daySelected: { backgroundColor: colors.dawnAction, shadowColor: colors.dawnAction, shadowOpacity: 0.4, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  dayPast: { opacity: 0.6 },
  number: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.dateChip, alignItems: "center", justifyContent: "center" },
  numberSelected: { backgroundColor: colors.surface },
  numberToday: { borderWidth: 2, borderColor: colors.gold },
  numberText: { lineHeight: 20 },
  dots: { gap: 2, marginTop: 4 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.faintDot },
  dotDone: { backgroundColor: colors.gold },
}));
