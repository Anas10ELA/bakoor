import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, Share, TextInput, View } from "react-native";
import { ALL_DAYS, ANCHOR_ORDER, BLUEPRINT_MAX_ITEMS, BLUEPRINT_NAME_MAX, BLUEPRINT_TITLE_MAX, BLUEPRINT_AUTHOR_MAX, WEEKDAY_NAMES, addDays, blueprintSummary, habitCount, habitItems, isWeekBlueprint, itemDays, itemsOnDay, nextDateOn, shareableItems, suggestedName, weekdayOf } from "@/lib/blueprint";
import { STARTER_TEMPLATES } from "@/lib/starterTemplates";
import { minutesToTime } from "@/lib/dayPath";
import { t } from "@/lib/i18n";
import { shareUrl, weekOrder } from "@/lib/weekRoutine";
import { ArrowDownToLine, Check, ChevronDown, CornerDownLeft, Link2, Minus, Pencil, Plus, Share2, Sparkles } from "./icons";
import { Switch } from "./AccountScreen";
import { storage } from "./prayerTimes";
import Sheet from "./Sheet";
import { colors, radius } from "./theme";
import { Button, Field, Row, Txt } from "./ui";
import { lang, styleSheet } from "./lang";

// «قوالب بكور» on the phone (letter N): share a routine as a link, open one
// (a friend's link or Bakoor's own template) and add it to your day, as on
// the website (BlueprintShareSheet, BlueprintForkSheet, StarterTemplates).
const names = WEEKDAY_NAMES.ar;
const ORDER = weekOrder(6);
const ltr = (text) => `⁦${text}⁩`;
const daysText = (days) => (days ? ORDER.filter((day) => days.includes(day)).map((day) => names[day]).join(t(lang(), "listComma")) : t(lang(), "weekEveryDay"));

function Chip({ label, on, onPress, role = "radio", disabled, style }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole={role} accessibilityState={role === "button" ? { selected: on, disabled } : { checked: on, disabled }} accessibilityLabel={label} style={({ pressed }) => [styles.chip, on && styles.chipOn, disabled && { opacity: 0.4 }, pressed && styles.pressed, style]}>
      <Txt size="meta" weight={on ? 700 : 600} align="center" color={on ? colors.indigo : colors.ink}>{label}</Txt>
    </Pressable>
  );
}

function CheckBox({ on, label, onPress, disabled }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled }} accessibilityLabel={label} style={styles.checkTarget}>
      <View style={[styles.check, on && styles.checkOn]}>{on ? <Check size={16} color={colors.surface} /> : null}</View>
    </Pressable>
  );
}

// «شارك روتينك كقالب»: from the habits tab (the week or one weekday) or from
// the live day (what is on it). Habits are on; one-off tasks off; prayers
// and reservations never. Only titles, minutes and prayers travel.
export function ShareSheet({ schedule = null, habits = [], author: authorName = "", planDay = null, initialDay = null, onClose }) {
  const [day, setDay] = useState(initialDay);
  const all = useMemo(() => (schedule ? shareableItems(schedule, habits) : habitItems(habits, day)), [schedule, habits, day]);
  const sharedDay = schedule ? planDay : day;
  const [chosen, setChosen] = useState(() => new Set(all.filter((item) => item.on).map((item) => item.key)));
  const firstDay = useRef(true);
  useEffect(() => {
    if (firstDay.current) { firstDay.current = false; return; }
    if (!schedule) setChosen(new Set(habitItems(habits, day).map((item) => item.key)));
  }, [day]);
  const items = all.filter((item) => chosen.has(item.key)).slice(0, BLUEPRINT_MAX_ITEMS);
  const [name, setName] = useState("");
  const accountName = String(authorName || "").trim().slice(0, BLUEPRINT_AUTHOR_MAX);
  const [showName, setShowName] = useState(Boolean(accountName));
  const author = showName ? accountName : "";
  const finalName = name.trim() || suggestedName(items.length ? items : all, lang(), sharedDay);
  const summary = blueprintSummary(items);
  const url = items.length ? shareUrl({ name: finalName, author, day: sharedDay, language: lang(), items }) : "";
  const [notice, setNotice] = useState("");
  const toggle = (key) => setChosen((current) => {
    const next = new Set(current);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });
  const share = async () => {
    if (!url) return;
    setNotice("");
    try {
      // The phone's share list (WhatsApp, Telegram, «نسخ»…); the link goes in the text.
      await Share.share({ message: `${t(lang(), "blueprintShareText", { name: finalName, items: habitCount(summary.count, lang()) })}\n${url}` });
    } catch {
      setNotice(url);
    }
  };
  const nothing = all.length === 0 && (schedule || day === null);

  return (
    <Sheet
      title={t(lang(), "blueprintShareTitle")}
      lead={t(lang(), "blueprintSharePrivacy")}
      onClose={onClose}
      footer={nothing ? null : <Button label={t(lang(), "blueprintShareAction", { count: items.length })} onPress={share} disabled={!items.length} icon={<Share2 size={18} color={colors.dawnInk} />} />}
    >
      {nothing ? <Txt color={colors.muted}>{t(lang(), "blueprintNothing")}</Txt> : (
        <>
          <View style={{ gap: 6 }}>
            <Txt size="meta" weight={600}>{t(lang(), "blueprintNameLabel")}</Txt>
            <Field value={name} onChangeText={setName} maxLength={BLUEPRINT_NAME_MAX} placeholder={suggestedName(items.length ? items : all, lang(), sharedDay)} />
          </View>
          {!schedule && (
            <View style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={t(lang(), "blueprintWhichDay")}>
              <Txt size="meta" weight={600}>{t(lang(), "blueprintWhichDay")}</Txt>
              <View style={styles.chips}>
                <Chip label={t(lang(), "blueprintEveryDay")} on={day === null} onPress={() => setDay(null)} />
                {ORDER.map((value) => <Chip key={value} label={names[value]} on={day === value} onPress={() => setDay(value)} />)}
              </View>
            </View>
          )}
          {!!accountName && (
            <Row style={styles.author}>
              <View style={[styles.flex, { gap: 2 }]}>
                <Txt weight={600}>{t(lang(), showName ? "blueprintAuthorShown" : "blueprintAuthorHidden", { author: accountName })}</Txt>
                <Txt size="meta" color={colors.muted}>{t(lang(), "blueprintAuthorFrom")}</Txt>
              </View>
              <Switch checked={showName} label={t(lang(), "blueprintAuthorSwitch")} onChange={() => setShowName((value) => !value)} />
            </Row>
          )}
          <View style={{ gap: 6 }}>
            <Txt size="meta" weight={600}>{t(lang(), "blueprintItemsLabel")}</Txt>
            {all.length === 0 && <Txt size="meta" color={colors.muted}>{t(lang(), "blueprintNoneThatDay")}</Txt>}
            {all.map((item) => {
              const on = chosen.has(item.key);
              return (
                <Pressable key={item.key} onPress={() => toggle(item.key)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={item.title} style={[styles.pick, on && styles.pickOn]}>
                  <View style={[styles.check, on && styles.checkOn]}>{on ? <Check size={16} color={colors.surface} /> : null}</View>
                  <View style={[styles.flex, { gap: 0 }]}>
                    <Txt weight={600}>{item.title}</Txt>
                    <Txt size="meta" color={colors.muted}>{[t(lang(), `habitAnchor_${item.anchor}`), t(lang(), "zaidMinutes", { value: item.minutes }), item.days ? daysText(item.days) : null, item.kind === "task" ? t(lang(), "blueprintOneOff") : null].filter(Boolean).join(" · ")}</Txt>
                  </View>
                </Pressable>
              );
            })}
          </View>
          {items.length > 0 ? (
            <View style={styles.link}>
              <Row style={{ gap: 6 }}>
                <Link2 size={16} color={colors.indigo} />
                <Txt size="meta" weight={600}>{t(lang(), "blueprintLinkLabel")}</Txt>
              </Row>
              <TextInput value={url} editable={false} selectTextOnFocus numberOfLines={1} accessibilityLabel={t(lang(), "blueprintLinkLabel")} style={styles.url} />
              <Txt size="meta" color={colors.muted}>{t(lang(), "blueprintLinkHint")}</Txt>
            </View>
          ) : <Txt size="meta" color={colors.muted}>{t(lang(), "blueprintChooseOne")}</Txt>}
          {!!notice && <Txt size="meta" color={colors.muted} selectable accessibilityLiveRegion="polite">{notice}</Txt>}
        </>
      )}
    </Sheet>
  );
}

// One item of a template: where it lands in this person's day, and — with
// «عدّل» — its name, prayer, minutes (and days, in a week template).
function ForkItem({ item, on, open, busy, week, onToggle, onOpen, onChange }) {
  const days = itemDays(item);
  const line = [
    t(lang(), `habitAnchor_${item.anchor}`),
    item.start !== null ? ltr(minutesToTime(item.start % 1440)) : null,
    t(lang(), "zaidMinutes", { value: item.minutes }),
    week ? daysText(days) : null,
  ].filter(Boolean).join(" · ");
  return (
    <View style={[styles.forkItem, open && styles.forkItemOpen]}>
      <Row style={{ gap: 4 }}>
        <CheckBox on={on} disabled={busy} label={t(lang(), "blueprintInclude", { title: item.title })} onPress={onToggle} />
        <View style={[styles.flex, { gap: 2, opacity: on ? 1 : 0.6 }]}>
          <Txt weight={600}>{item.title}</Txt>
          <Txt size="meta" color={colors.muted}>{line}</Txt>
          {item.status !== "fits" && (
            <Row style={{ gap: 4 }}>
              {item.status === "moved" && <CornerDownLeft size={14} color={colors.goldText} />}
              <Txt size="meta" color={colors.goldText} style={styles.flex}>{t(lang(), `blueprintStatus_${item.status}`, { title: item.duplicateOf || "" })}</Txt>
            </Row>
          )}
        </View>
        <Pressable onPress={onOpen} disabled={busy} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${t(lang(), open ? "blueprintEditDone" : "blueprintEdit")}: ${item.title}`} style={({ pressed }) => [styles.editToggle, pressed && styles.pressed]}>
          {open ? <ChevronDown size={18} color={colors.indigo} /> : <Pencil size={16} color={colors.indigo} />}
          <Txt size="meta" weight={600} color={colors.indigo}>{t(lang(), open ? "blueprintEditDone" : "blueprintEdit")}</Txt>
        </Pressable>
      </Row>
      {open && (
        <View style={styles.editor}>
          <View style={{ gap: 6 }}>
            <Txt size="meta" weight={600}>{t(lang(), "blueprintEditTitle")}</Txt>
            <Field value={item.title} maxLength={BLUEPRINT_TITLE_MAX} onChangeText={(title) => onChange({ title })} onEndEditing={() => { if (!String(item.title).trim()) onChange({ title: item.original }); }} />
          </View>
          <View style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={t(lang(), "blueprintEditPrayer")}>
            <Txt size="meta" weight={600}>{t(lang(), "blueprintEditPrayer")}</Txt>
            <View style={styles.chips}>
              {ANCHOR_ORDER.map((anchor) => <Chip key={anchor} label={t(lang(), `blueprintAnchorShort_${anchor}`)} on={item.anchor === anchor} onPress={() => onChange({ anchor })} />)}
            </View>
          </View>
          <View style={{ gap: 6 }}>
            <Txt size="meta" weight={600}>{t(lang(), "blueprintEditMinutes")}</Txt>
            <Row style={{ gap: 8 }}>
              <Pressable onPress={() => onChange({ minutes: Math.min(240, item.minutes + 5) })} disabled={item.minutes >= 240} accessibilityRole="button" accessibilityLabel={t(lang(), "blueprintMore")} style={[styles.step, item.minutes >= 240 && { opacity: 0.4 }]}><Plus size={18} color={colors.indigo} /></Pressable>
              <Txt weight={700} align="center" style={{ minWidth: 72 }} accessibilityLiveRegion="polite">{t(lang(), "zaidMinutes", { value: item.minutes })}</Txt>
              <Pressable onPress={() => onChange({ minutes: Math.max(5, item.minutes - 5) })} disabled={item.minutes <= 5} accessibilityRole="button" accessibilityLabel={t(lang(), "blueprintLess")} style={[styles.step, item.minutes <= 5 && { opacity: 0.4 }]}><Minus size={18} color={colors.indigo} /></Pressable>
            </Row>
          </View>
          {week && (
            <View style={{ gap: 6 }}>
              <Txt size="meta" weight={600}>{t(lang(), "blueprintEditDays")}</Txt>
              <View style={styles.chips}>
                {ORDER.map((value) => {
                  const current = days || ALL_DAYS;
                  const pressed = current.includes(value);
                  return <Chip key={value} role="button" label={names[value]} on={pressed} onPress={() => {
                    const next = pressed ? current.filter((d) => d !== value) : [...current, value];
                    if (next.length) onChange({ days: next.length === 7 ? undefined : next });
                  }} />;
                })}
              </View>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

// A routine someone shared, or one of Bakoor's templates: each item where it
// would land in this person's day (the planner itself), editable, and added
// with one gold button. Nothing already in the day changes.
export function ForkSheet({ blueprint, previewFor, today, tomorrow, busy = false, error = "", onAdd, onClose }) {
  const week = useMemo(() => isWeekBlueprint(blueprint.items), [blueprint]);
  const [draft, setDraft] = useState(() => blueprint.items.map((item) => ({ ...item, original: item.title })));
  const [mode, setMode] = useState(week ? "week" : "today");
  const [otherDate, setOtherDate] = useState(() => addDays(today, 2));
  const [days, setDays] = useState(() => (Number.isInteger(blueprint.day) ? [blueprint.day] : [...ALL_DAYS]));
  const [stripDay, setStripDay] = useState(() => {
    const todayDay = weekdayOf(today);
    return itemsOnDay(blueprint.items, todayDay).length ? todayDay : ORDER.find((day) => itemsOnDay(blueprint.items, day).length) ?? todayDay;
  });
  const visible = useMemo(() => draft.map((item, index) => ({ item, index })).filter(({ item }) => !week || itemsOnDay([item], stripDay).length), [draft, week, stripDay]);
  const targetDate = mode === "today" ? today
    : mode === "tomorrow" ? tomorrow
      : mode === "date" ? otherDate
        : mode === "week" ? nextDateOn(today, [stripDay])
          : nextDateOn(today, days.length ? days : ALL_DAYS);
  const preview = useMemo(() => previewFor(visible.map(({ item }) => item), targetDate).map((entry, k) => ({ ...entry, id: `bp-${visible[k].index}` })), [visible, previewFor, targetDate]);
  // Everything is chosen at first, except duplicates and «no room» the first
  // time they are seen; after that the person decides.
  const [chosen, setChosen] = useState(() => new Set(blueprint.items.map((_, index) => `bp-${index}`)));
  const seen = useRef(new Set());
  useEffect(() => {
    const fresh = preview.filter((item) => !seen.current.has(item.id));
    if (!fresh.length) return;
    fresh.forEach((item) => seen.current.add(item.id));
    const off = fresh.filter((item) => !item.on).map((item) => item.id);
    if (off.length) setChosen((current) => { const next = new Set(current); off.forEach((id) => next.delete(id)); return next; });
  }, [preview]);
  const [open, setOpen] = useState(null);
  const summary = useMemo(() => blueprintSummary(draft), [draft]);
  const tidy = (item) => ({ ...item, title: String(item.title).trim() || item.original });
  const selected = mode === "week"
    ? draft.map((item, index) => ({ ...item, id: `bp-${index}` })).filter((item) => chosen.has(item.id)).map(tidy)
    : preview.filter((item) => chosen.has(item.id)).map(tidy);
  const edited = draft.some((item, index) => item.title !== blueprint.items[index].title || item.anchor !== blueprint.items[index].anchor || item.minutes !== blueprint.items[index].minutes || String(itemDays(item)) !== String(itemDays(blueprint.items[index])));
  const toggle = (id) => setChosen((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const change = (index, changes) => {
    setDraft((current) => current.map((item, i) => {
      if (i !== index) return item;
      const next = { ...item, ...changes };
      if ("days" in changes && !changes.days) delete next.days;
      return next;
    }));
    setChosen((current) => new Set(current).add(`bp-${index}`));
  };
  const reset = () => { setDraft(blueprint.items.map((item) => ({ ...item, original: item.title }))); setOpen(null); };
  const addLabel = mode === "week" ? "blueprintAddWeek" : mode === "weekly" ? "blueprintAddWeekly" : mode === "today" ? "blueprintAdd" : "blueprintAddOn";
  const modes = week ? ["week", "today", "tomorrow", "date"] : ["today", "tomorrow", "date", "weekly"];
  const others = Array.from({ length: 7 }, (_, index) => addDays(today, index + 2));
  const add = () => onAdd(selected, mode === "week" ? { mode: "week" } : mode === "weekly" ? { mode, days } : { mode: "date", date: targetDate });

  return (
    <Sheet
      kicker={blueprint.author ? t(lang(), "blueprintMadeBy", { author: blueprint.author }) : t(lang(), "blueprintForkEyebrow")}
      title={blueprint.name || t(lang(), "blueprintUntitled")}
      lead={week ? t(lang(), "blueprintWeekLine", { items: habitCount(summary.count, lang()) }) : t(lang(), "blueprintForkLine", { items: habitCount(summary.count, lang()), minutes: summary.minutes })}
      onClose={busy ? () => {} : onClose}
      footer={(
        <View style={{ gap: 8 }}>
          {!!error && <Txt size="meta" color={colors.coral} accessibilityLiveRegion="assertive">{error}</Txt>}
          <Button label={t(lang(), addLabel, { count: selected.length, day: names[weekdayOf(targetDate)] })} onPress={add} busy={busy} disabled={!selected.length || (mode === "weekly" && !days.length)} icon={<ArrowDownToLine size={18} color={colors.dawnInk} />} />
          <Txt size="meta" color={colors.muted} align="center">{t(lang(), mode === "week" || mode === "weekly" ? "blueprintForkNote" : "blueprintForkNoteDay")}</Txt>
        </View>
      )}
    >
      <View style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={t(lang(), "blueprintWhen")}>
        <Txt size="meta" weight={600}>{t(lang(), "blueprintWhen")}</Txt>
        <Row style={{ gap: 6 }}>
          {modes.map((value) => <Chip key={value} label={t(lang(), `blueprintWhen_${value}`)} on={mode === value} onPress={() => setMode(value)} style={styles.flex} />)}
        </Row>
        {mode === "date" && (
          <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t(lang(), "blueprintWhen_date")}>
            {others.map((value) => <Chip key={value} label={`${names[weekdayOf(value)]} ${Number(value.slice(8))}`} on={otherDate === value} onPress={() => setOtherDate(value)} />)}
          </View>
        )}
        {mode === "weekly" && (
          <View style={styles.chips}>
            {ORDER.map((value) => <Chip key={value} role="button" label={names[value]} on={days.includes(value)} onPress={() => setDays(days.includes(value) ? days.filter((d) => d !== value) : [...days, value])} />)}
          </View>
        )}
      </View>
      {week && (
        <View style={{ gap: 6 }}>
          <Txt size="meta" weight={600}>{t(lang(), mode === "week" ? "blueprintWeekShow" : "blueprintWeekPick")}</Txt>
          <View style={styles.chips} accessibilityRole="tablist">
            {ORDER.map((value) => {
              const count = itemsOnDay(draft, value).length;
              return <Chip key={value} role="tab" label={names[value]} on={stripDay === value} disabled={!count} onPress={() => { setStripDay(value); setOpen(null); }} />;
            })}
          </View>
        </View>
      )}
      <Txt size="meta" color={colors.muted}>{t(lang(), week ? (mode === "week" ? "blueprintForkHintWeek" : "blueprintForkHintWeekDay") : mode === "weekly" ? "blueprintForkHintWeekly" : "blueprintForkHint", { day: names[stripDay] })}</Txt>
      <View style={styles.list} accessibilityLabel={t(lang(), "blueprintItemsLabel")}>
        {preview.map((item) => {
          const index = Number(item.id.slice(3));
          return (
            <ForkItem
              key={item.id}
              item={item}
              on={chosen.has(item.id)}
              open={open === item.id}
              busy={busy}
              week={week}
              onToggle={() => toggle(item.id)}
              onOpen={() => setOpen((current) => (current === item.id ? null : item.id))}
              onChange={(changes) => change(index, changes)}
            />
          );
        })}
      </View>
      {edited && <Button kind="text" label={t(lang(), "blueprintResetEdits")} onPress={reset} disabled={busy} />}
    </Sheet>
  );
}

// «ابدأ بقالب جاهز»: Bakoor's own templates, three first, the rest on
// request; hidden for good with «إخفاء» (kept on the phone).
const STARTERS_HIDDEN_KEY = "bakoor-starters-hidden-v1";
const FIRST_STARTERS = ["bukoor", "light-wird", "after-work"];
export function StarterTemplates({ onOpen }) {
  const [hidden, setHidden] = useState(() => storage.getString(STARTERS_HIDDEN_KEY) === "1");
  const [all, setAll] = useState(false);
  if (hidden) return null;
  const ordered = [...STARTER_TEMPLATES].sort((a, b) => (FIRST_STARTERS.indexOf(a.id) + 1 || 99) - (FIRST_STARTERS.indexOf(b.id) + 1 || 99));
  const shown = all ? ordered : ordered.slice(0, 3);
  const hide = () => { storage.set(STARTERS_HIDDEN_KEY, "1"); setHidden(true); };
  return (
    <View style={styles.starters}>
      <Row style={{ gap: 8 }}>
        <Sparkles size={18} color={colors.gold} />
        <Txt weight={700} accessibilityRole="header" style={styles.flex}>{t(lang(), "startersTitle")}</Txt>
        <Button kind="text" label={t(lang(), "startersHide")} onPress={hide} style={{ paddingHorizontal: 12 }} />
      </Row>
      {shown.map((template) => (
        <Pressable key={template.id} onPress={() => onOpen(template)} accessibilityRole="button" style={({ pressed }) => [styles.starter, pressed && styles.pressed]}>
          <View style={[styles.flex, { gap: 2 }]}>
            <Txt weight={700}>{template.name}</Txt>
            <Txt size="meta" color={colors.muted}>{template.blurb || ""}</Txt>
          </View>
          <Txt size="meta" weight={600} color={colors.goldText}>{habitCount(template.items.length, lang())}</Txt>
        </Pressable>
      ))}
      {!all && ordered.length > 3 && <Button kind="text" label={t(lang(), "startersAll", { count: ordered.length })} onPress={() => setAll(true)} />}
    </View>
  );
}

const styles = styleSheet(() => ({
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
  chips: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 48, paddingHorizontal: 12, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  chipOn: { borderColor: colors.indigo, backgroundColor: colors.indigoSoft },
  checkTarget: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  check: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: colors.hairline, alignItems: "center", justifyContent: "center" },
  checkOn: { backgroundColor: colors.indigo, borderColor: colors.indigo },
  author: { gap: 12, padding: 12, borderRadius: radius.control, backgroundColor: colors.indigoSoft },
  pick: { minHeight: 56, flexDirection: "row-reverse", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline },
  pickOn: { borderColor: colors.indigo },
  link: { gap: 6, padding: 12, borderRadius: radius.control, backgroundColor: colors.canvas },
  url: { minHeight: 48, borderWidth: 1, borderColor: colors.hairline, borderRadius: radius.control, paddingHorizontal: 12, color: colors.muted, backgroundColor: colors.surface, textAlign: "left", writingDirection: "ltr", fontSize: 13 },
  list: { gap: 8 },
  forkItem: { borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, paddingVertical: 4, paddingLeft: 4 },
  forkItemOpen: { borderColor: colors.indigo },
  editToggle: { minWidth: 48, minHeight: 48, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 8, borderRadius: radius.control },
  editor: { gap: 12, padding: 12, paddingTop: 4 },
  step: { width: 48, height: 48, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, alignItems: "center", justifyContent: "center" },
  starters: { gap: 10, padding: 16, borderRadius: radius.card, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.goldSoft },
  starter: { minHeight: 64, flexDirection: "row-reverse", alignItems: "center", gap: 12, padding: 12, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface },
}));
