import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { t } from "@/lib/i18n";
import {formatTime, from12, minuteOptions, pad, parseTime, snapIndex, to12} from "@/lib/timeWheel";
import { Check, Clock3, Keyboard } from "./icons";
import Sheet from "./Sheet";
import { colors, radius } from "./theme";
import { Button, Field, Num, Row, Txt } from "./ui";
import { lang, styleSheet } from "./lang";

// The website's TimeField (DESIGN.md, Time fields): never the system clock
// dialog. The field shows «10:30 م»; a tap opens a sheet with hour and
// minute wheels that snap (minutes in 5s), a centred gold band, a ص/م
// switch and one «تم 10:30 م»; «اكتب الوقت» falls back to typing. Values
// in and out stay "HH:MM" (24 h).

const ITEM = 48;
const HEIGHT = ITEM * 5;
const CLOCK = /^([01]?\d|2[0-3]):[0-5]\d$/;

function Wheel({ values, value, onChange, label, format = pad }) {
  const ref = useRef(null);
  const settle = useRef(null);
  const offset = useRef(0);
  const index = Math.max(0, values.indexOf(value));
  // The row under the band while the wheel still turns.
  const [live, setLive] = useState(index);
  useEffect(() => {
    setLive(index);
    if (snapIndex(offset.current, ITEM, values.length) !== index || Math.abs(offset.current - index * ITEM) > 1) {
      ref.current?.scrollTo({ y: index * ITEM, animated: false });
    }
  }, [index, values.length]);
  useEffect(() => () => clearTimeout(settle.current), []);
  const commit = (y) => {
    const next = snapIndex(y, ITEM, values.length);
    if (Math.abs(y - next * ITEM) > 1) ref.current?.scrollTo({ y: next * ITEM, animated: true });
    if (values[next] !== value) onChange(values[next]);
  };
  const onScroll = (event) => {
    const y = event.nativeEvent.contentOffset.y;
    offset.current = y;
    setLive(snapIndex(y, ITEM, values.length));
    clearTimeout(settle.current);
    settle.current = setTimeout(() => commit(y), 120);
  };
  const move = (delta) => {
    const next = Math.min(values.length - 1, Math.max(0, index + delta));
    ref.current?.scrollTo({ y: next * ITEM, animated: true });
    onChange(values[next]);
  };
  return (
    <ScrollView
      ref={ref}
      style={styles.wheel}
      contentOffset={{ x: 0, y: index * ITEM }}
      contentContainerStyle={{ paddingVertical: ITEM * 2 }}
      snapToInterval={ITEM}
      decelerationRate="fast"
      showsVerticalScrollIndicator={false}
      nestedScrollEnabled
      scrollEventThrottle={16}
      onScroll={onScroll}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: format(value) }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(event) => move(event.nativeEvent.actionName === "increment" ? 1 : -1)}
    >
      {values.map((item, position) => {
        const distance = Math.abs(position - live);
        return (
          <Pressable key={item} onPress={() => move(position - index)} style={styles.item} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Num
              weight={distance === 0 ? 700 : 400}
              color={distance === 0 ? colors.ink : colors.muted}
              style={[styles.itemText, distance === 0 && styles.itemSelected, { opacity: distance === 0 ? 1 : distance === 1 ? 0.7 : 0.45 }]}
            >
              {format(item)}
            </Num>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function TimeWheelSheet({ value, title, step = 5, onDone, onClose }) {
  const start = parseTime(value);
  const [hours, setHours] = useState(start.hours);
  const [minutes, setMinutes] = useState(start.minutes);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState(formatTime(start.hours, start.minutes));
  const { hour12, pm } = to12(hours);
  const setHour12 = (next) => setHours(from12(next, pm));
  const setPm = (next) => setHours(from12(hour12, next));
  const type = (text) => {
    const clean = text.replace(/[^\d:]/g, "").slice(0, 5);
    setTyped(clean);
    if (CLOCK.test(clean)) { const next = parseTime(clean); setHours(next.hours); setMinutes(next.minutes); }
  };
  const shown = `${hour12}:${pad(minutes)}`;
  const period = t(lang(), pm ? "timePickerPm" : "timePickerAm");
  return (
    <Sheet title={title || t(lang(), "timePickerTitle")} onClose={onClose}>
      {typing ? (
        <View style={{ gap: 6 }}>
          <Txt weight={600} style={styles.small14}>{t(lang(), "timePickerType")}</Txt>
          <Field
            value={typed}
            onChangeText={type}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            autoFocus
            accessibilityLabel={t(lang(), "timePickerType")}
            style={[styles.typed, !CLOCK.test(typed) && { borderColor: colors.coral }]}
          />
        </View>
      ) : (
        <View style={styles.wheels}>
          <View style={styles.band} pointerEvents="none" />
          <Wheel values={[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]} value={hour12} onChange={setHour12} label={t(lang(), "timePickerHours")} format={(item) => String(item)} />
          <Txt weight={700} color={colors.gold} style={styles.colon} importantForAccessibility="no">:</Txt>
          <Wheel values={minuteOptions(step, minutes)} value={minutes} onChange={setMinutes} label={t(lang(), "timePickerMinutes")} />
        </View>
      )}
      <Row style={styles.meridiem} accessibilityRole="radiogroup" accessibilityLabel={t(lang(), "timePickerPeriod")}>
        {[false, true].map((option) => {
          const on = pm === option;
          return (
            <Pressable key={String(option)} onPress={() => setPm(option)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.meridiemItem, on && styles.meridiemOn]}>
              <Txt weight={600} color={on ? colors.ink : colors.muted}>{t(lang(), option ? "timePickerPm" : "timePickerAm")}</Txt>
            </Pressable>
          );
        })}
      </Row>
      <Button label={`${t(lang(), "timePickerDone")} ${shown} ${period}`} onPress={() => onDone(formatTime(hours, minutes))} icon={<Check size={20} color={colors.dawnInk} />} />
      <Pressable onPress={() => { setTyped(formatTime(hours, minutes)); setTyping((on) => !on); }} accessibilityRole="button" style={styles.toggle}>
        {typing ? <Clock3 size={16} color={colors.green} /> : <Keyboard size={16} color={colors.green} />}
        <Txt weight={600} color={colors.green}>{t(lang(), typing ? "timePickerWheels" : "timePickerType")}</Txt>
      </Pressable>
    </Sheet>
  );
}

// The field itself: looks like an input and shows the time with ص/م.
export default function TimeField({ value, onChange, label, title = "", step = 5, invalid = false, disabled = false }) {
  const [open, setOpen] = useState(false);
  const hasValue = /^\d{1,2}:\d{2}/.test(String(value || ""));
  const { hours, minutes } = parseTime(value);
  const { hour12, pm } = to12(hours);
  const period = t(lang(), pm ? "timePickerPm" : "timePickerAm");
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${hasValue ? `${hour12}:${pad(minutes)} ${period}` : "--:--"}`}
        accessibilityState={{ disabled }}
        style={({ pressed }) => [styles.field, invalid && { borderColor: colors.coral }, disabled && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}
      >
        <Clock3 size={17} color={colors.muted} />
        <Num weight={600}>{hasValue ? `${hour12}:${pad(minutes)}` : "--:--"}</Num>
        {hasValue && <Txt size="meta" color={colors.muted}>{period}</Txt>}
      </Pressable>
      {open && <TimeWheelSheet value={value} title={title || label} step={step} onClose={() => setOpen(false)} onDone={(next) => { setOpen(false); onChange(next); }} />}
    </>
  );
}

const styles = styleSheet(() => ({
  small14: { fontSize: 14, lineHeight: 22 },
  field: { flexDirection: "row-reverse", alignItems: "center", gap: 8, minHeight: 48, paddingHorizontal: 12, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface },
  wheels: { flexDirection: "row", alignItems: "center", height: HEIGHT, paddingHorizontal: 24, overflow: "hidden" },
  band: { position: "absolute", left: 16, right: 16, top: (HEIGHT - 52) / 2, height: 52, borderRadius: 16, backgroundColor: colors.goldSoft },
  wheel: { flex: 1, height: HEIGHT },
  item: { height: ITEM, alignItems: "center", justifyContent: "center" },
  itemText: { fontSize: 22, lineHeight: 30 },
  itemSelected: { fontSize: 34, lineHeight: 44 },
  colon: { width: 28, textAlign: "center", fontSize: 32, lineHeight: 40 },
  typed: { fontSize: 22, textAlign: "center", writingDirection: "ltr" },
  meridiem: { gap: 8, padding: 4, borderRadius: 999, backgroundColor: colors.indigoSoft },
  meridiemItem: { flex: 1, minHeight: 48, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  meridiemOn: { backgroundColor: colors.surface },
  toggle: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 48 },
}));
