import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import {
  BREAK_REWARDS, FRICTION_STEPS, URGE_FEELINGS, URGE_PLACES, URGE_TIMES, breakHabitFields, breakPlanText, breakStats,
  daysFree, daysLabel, insteadIdeas, readBreakPlan, timesLabel, usualCue,
} from "@/lib/habitKinds";
import { localizeTitle, t } from "@/lib/i18n";
import { Check, Ellipsis, Lightbulb, RotateCcw, ShieldCheck, Sprout, Timer } from "./icons";
import Sheet from "./Sheet";
import { feedback } from "./feedback";
import { colors, radius, shadow } from "./theme";
import { Button, Field, Num, Row, Txt } from "./ui";
import { lang, styleSheet } from "./lang";

// Post-beta batch 3: habits to break. No time in the day; a count of the
// days free, one tap for a slip, and «زيد» with things to do instead.
// Post-beta batch 4: the habit loop (العادات الذرية، قوة العادات). The form
// asks what the habit gives (the reward), when it comes, the alternative,
// one step that makes it harder, and why; «تأتيني الرغبة الآن» helps at the
// moment of the urge; the slip sheet notes time, place and feeling; Zayd
// learns which alternative worked. Offline: no AI.

const label = (key) => t(lang(), key);
// Mid-sentence in English the chip labels lose their capital.
const inline = (text) => (lang() === "en" ? text.charAt(0).toLowerCase() + text.slice(1) : text);

function Chips({ values, value, onChange, labelOf, allowNone = false, noneLabel = null }) {
  const items = allowNone ? [...values, null] : values;
  return (
    <View style={styles.chips} accessibilityRole="radiogroup">
      {items.map((item) => {
        const on = value === item;
        return (
          <Pressable key={item || "none"} onPress={() => onChange(on && !allowNone ? null : item)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.chip, on && styles.chipOn]}>
            <Txt weight={600} color={on ? colors.indigo : colors.ink}>{item ? labelOf(item) : noneLabel}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

function Group({ title, hint = null, children }) {
  return (
    <View style={{ gap: 6 }}>
      <Txt size="meta" weight={600} color={colors.muted}>{title}</Txt>
      {children}
      {!!hint && <Txt size="meta" color={colors.muted}>{hint}</Txt>}
    </View>
  );
}

function IdeaRows({ ideas, value, onChange }) {
  return ideas.map((idea) => {
    const on = value === idea;
    return (
      <Pressable key={idea} onPress={() => onChange(idea)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.idea, on && styles.ideaOn]}>
        <View style={[styles.box, on && styles.boxOn]}>{on && <Check size={14} color={colors.dawnInk} />}</View>
        <View style={[styles.flex, { gap: 2 }]}>
          <Txt weight={600}>{label(`instead_${idea}`)}</Txt>
          <Txt size="meta" color={colors.muted}>{label(`instead_${idea}_tip`)}</Txt>
        </View>
      </Pressable>
    );
  });
}

export const planLine = (plan) => (plan.instead
  ? t(lang(), plan.when ? "breakPlanLine" : "breakPlanLineAny", { when: plan.when ? label(`habitAnchor_${plan.when}`) : "", idea: label(`instead_${plan.instead}`) })
  : "");

// «زيد: تأتيك غالباً بعد العشاء والأذكار، في السرير، وأنت متعب.»
export function cueLine(cue) {
  const parts = [
    cue.when ? inline(label(`habitAnchor_${cue.when}`)) : null,
    cue.where ? inline(label(`urgePlace_${cue.where}`)) : null,
    cue.feel ? label(`urgeFeelLine_${cue.feel}`) : null,
  ].filter(Boolean);
  return parts.length ? t(lang(), "zaidPattern", { cue: parts.join(lang() === "en" ? ", " : "، ") }) : "";
}

// «أبني عادة / أترك عادة» at the top of a new habit's form.
export function KindSwitch({ kind, onChange }) {
  return (
    <Row style={styles.switch} accessibilityRole="radiogroup" accessibilityLabel={t(lang(), "habitKindLabel")}>
      {[["build", Sprout], ["break", ShieldCheck]].map(([value, Icon]) => {
        const on = kind === value;
        return (
          <Pressable key={value} onPress={() => onChange(value)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.switchItem, on && styles.switchOn]}>
            <Icon size={16} color={on ? colors.indigo : colors.muted} />
            <Txt weight={on ? 700 : 600} color={on ? colors.indigo : colors.muted}>{t(lang(), value === "build" ? "habitKindBuild" : "habitKindBreak")}</Txt>
          </Pressable>
        );
      })}
    </Row>
  );
}

// The break form, as a plan: what it gives (the reward), when it comes,
// what to do instead (from the reward), one step that makes it harder, and
// why. Only the name and the reward are needed.
export function BreakComposer({ habit, top = null, onSave, onClose }) {
  const editing = Boolean(habit);
  const start = readBreakPlan(habit);
  const [title, setTitle] = useState(habit?.title || "");
  const [reward, setReward] = useState(start.reward);
  const [when, setWhen] = useState(start.when);
  const [instead, setInstead] = useState(start.instead);
  const [friction, setFriction] = useState(start.friction);
  const [why, setWhy] = useState(habit?.break_why || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Ideas for this reward and time; a pick from before stays on the list.
  const ideas = useMemo(() => {
    const draft = { id: habit?.id || "draft", category: habit?.category, break_plan: breakPlanText({ reward, when }) };
    const list = insteadIdeas(draft, [], when, 4);
    return instead && !list.includes(instead) ? [instead, ...list.slice(0, 3)] : list;
  }, [habit, reward, when, instead]);
  const chosen = instead || (reward ? ideas[0] : null);
  const submit = async () => {
    const result = breakHabitFields({ title, category: habit?.category || "personal", reward, when, instead: chosen, friction, why }, { editing, requireReward: true });
    if (result.error) { setError(t(lang(), result.error)); return; }
    setSaving(true);
    setError("");
    try {
      await onSave(result.fields);
      feedback("success");
      onClose();
    } catch {
      setError(t(lang(), "habitSaveError"));
      setSaving(false);
    }
  };
  return (
    <Sheet
      kicker={t(lang(), "breakHabitKicker")}
      title={t(lang(), editing ? "habitEditTitle" : "breakHabitTitle")}
      onClose={onClose}
      footer={<Button label={t(lang(), editing ? "saveHabitChanges" : "addHabit")} onPress={submit} busy={saving} icon={<Check size={18} color={colors.dawnInk} />} />}
    >
      {top}
      <Group title={label("breakHabitName")}>
        <Field value={title} onChangeText={setTitle} placeholder={label("breakHabitPlaceholder")} maxLength={120} autoFocus={!editing} />
      </Group>
      <Group title={label("breakRewardLabel")} hint={label("breakRewardHint")}>
        <Chips values={BREAK_REWARDS} value={reward} onChange={(value) => { setReward(value); setInstead(null); }} labelOf={(value) => label(`reward_${value}`)} />
      </Group>
      <Group title={label("breakWhenLabel")}>
        <Chips values={URGE_TIMES} value={when} onChange={setWhen} labelOf={(value) => label(`habitAnchor_${value}`)} allowNone noneLabel={label("slipWhenUnknown")} />
      </Group>
      {!!reward && (
        <Group title={label("breakInsteadLabel")}>
          <IdeaRows ideas={ideas} value={chosen} onChange={setInstead} />
          <Txt size="meta" color={colors.goldText}>{planLine({ when, instead: chosen })}</Txt>
        </Group>
      )}
      <Group title={label("breakFrictionLabel")}>
        <Chips values={FRICTION_STEPS} value={friction} onChange={setFriction} labelOf={(value) => label(`friction_${value}`)} />
      </Group>
      <Group title={label("breakWhyLabel")}>
        <Field value={why} onChangeText={setWhy} placeholder={label("breakWhyPlaceholder")} maxLength={200} />
      </Group>
      <Row style={styles.hint}>
        <ShieldCheck size={17} color={colors.indigo} />
        <Txt size="meta" color={colors.ink} style={styles.flex}>{label("breakHabitHint")}</Txt>
      </Row>
      {!!error && <Txt color={colors.coral} accessibilityLiveRegion="polite">{error}</Txt>}
    </Sheet>
  );
}

// One habit to break: the days free large, the plan, what Zayd has noticed,
// «لا تتعثّر مرتين» after a slip, then «تأتيني الرغبة الآن» (the main action)
// and «تعثّرت اليوم» (or its undo).
export function BreakHabitCard({ habit, logs, today, onUrge, onSlip, onUndo, onMenu }) {
  const free = daysFree(habit, logs, today);
  const stats = breakStats(habit, logs, today);
  const plan = readBreakPlan(habit);
  const title = localizeTitle(habit.title, lang());
  const todayLog = logs.find((log) => log.habit_id === habit.id && log.log_date === today) || null;
  const slippedToday = free.slippedToday;
  const zaid = cueLine(usualCue(habit, logs)) || (plan.instead ? "" : t(lang(), "zaidTryLine", { idea: label(`instead_${insteadIdeas(habit, logs)[0]}`) }));
  const paused = habit.active === false;
  return (
    <View style={[styles.card, paused && { opacity: 0.6 }]}>
      <Row style={{ gap: 8, alignItems: "flex-start" }}>
        <View style={[styles.flex, { gap: 0 }]} accessible accessibilityLabel={t(lang(), "daysFreeAria", { count: daysLabel(free.current, lang()), title, best: daysLabel(free.best, lang()) })}>
          <Txt style={styles.big} weight={700}>{free.current > 0 ? daysLabel(free.current, lang()) : label(slippedToday ? "slipTitle" : "daysFreeFirst")}</Txt>
          <Txt weight={600} color={colors.muted} numberOfLines={2}>{t(lang(), "daysFreeLabel", { title })}</Txt>
          {free.best > free.current && <Txt size="meta" color={colors.muted}>{t(lang(), "daysFreeBest", { count: daysLabel(free.best, lang()) })}</Txt>}
          {stats.window >= 7 && stats.freeDays < stats.window && <Txt size="meta" color={colors.muted}>{t(lang(), "freeOfWindow", { free: stats.freeDays, window: stats.window })}</Txt>}
          {stats.resisted > 0 && <Txt size="meta" weight={600} color={colors.green}>{t(lang(), "resistedLine", { count: timesLabel(stats.resisted, lang()) })}</Txt>}
        </View>
        <Pressable onPress={onMenu} accessibilityRole="button" accessibilityLabel={t(lang(), "habitActions", { title })} style={({ pressed }) => [styles.menu, pressed && { opacity: 0.7 }]}>
          <Ellipsis size={20} color={colors.muted} />
        </Pressable>
      </Row>
      {(!!plan.instead || !!plan.friction || !!habit.break_why) && (
        <View style={{ gap: 4 }}>
          {!!plan.instead && <Txt size="meta" color={colors.goldText}>{planLine(plan)}</Txt>}
          {!!plan.friction && <Txt size="meta" color={colors.muted}>{t(lang(), "breakFrictionLine", { step: label(`friction_${plan.friction}`) })}</Txt>}
          {!!habit.break_why && <Txt size="meta" color={colors.muted} numberOfLines={2}>{t(lang(), "breakWhyLine", { why: habit.break_why })}</Txt>}
        </View>
      )}
      {(!!zaid || !!stats.missTwice) && (
        <Row style={styles.zaid}>
          <Lightbulb size={16} color={colors.indigo} />
          <Txt size="meta" color={colors.ink} style={styles.flex}>{[stats.missTwice ? label(`missTwice_${stats.missTwice}`) : null, zaid || null].filter(Boolean).join(" ")}</Txt>
        </Row>
      )}
      {!paused && (
        <View style={{ gap: 8 }}>
          {!slippedToday && <Button label={label("urgeNow")} onPress={() => onUrge(habit)} icon={<Timer size={18} color={colors.dawnInk} />} />}
          {slippedToday
            ? <Button kind="text" label={label("slipUndo")} onPress={() => onUndo(habit, todayLog)} disabled={!todayLog?.id} icon={<RotateCcw size={16} color={colors.indigo} />} />
            : <Button kind="secondary" label={label("slipToday")} onPress={() => onSlip(habit)} />}
        </View>
      )}
    </View>
  );
}

// «تأتيني الرغبة الآن»: the reason, the plan (or Zayd's best ideas), an
// optional two-minute timer, then «هل مرّت؟». A passed urge counts for the
// person and for the idea; a slip counts against the idea.
const URGE_SECONDS = 120;
export function UrgeSheet({ habit, logs, onPassed, onSlipped, onClose }) {
  const plan = readBreakPlan(habit);
  const ideas = useMemo(() => insteadIdeas(habit, logs), [habit, logs]);
  const [idea, setIdea] = useState(ideas[0]);
  const [left, setLeft] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!left) return undefined;
    const timer = setTimeout(() => setLeft((value) => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  useEffect(() => { if (left === 0) feedback("success"); }, [left]);
  const finish = async (passed) => {
    setSaving(true);
    await (passed ? onPassed(idea) : onSlipped(idea));
    setSaving(false);
    onClose();
  };
  const clock = left === null ? "" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (
    <Sheet
      kicker={localizeTitle(habit.title, lang())}
      title={label("urgeTitle")}
      lead={label("urgeLead")}
      onClose={onClose}
      footer={(
        <View style={{ gap: 8 }}>
          <Txt weight={600} style={{ textAlign: "center" }}>{label("urgeAsk")}</Txt>
          <Button label={label("urgePassed")} onPress={() => finish(true)} busy={saving} icon={<Check size={18} color={colors.dawnInk} />} />
          <Button kind="text" label={label("urgeSlipped")} onPress={() => finish(false)} disabled={saving} />
        </View>
      )}
    >
      {!!habit.break_why && (
        <Row style={styles.hint}>
          <ShieldCheck size={17} color={colors.indigo} />
          <Txt color={colors.ink} style={styles.flex}>{t(lang(), "breakWhyLine", { why: habit.break_why })}</Txt>
        </Row>
      )}
      <Group title={label(plan.instead && idea === plan.instead ? "urgeYourPlan" : "zaidKicker")}>
        <IdeaRows ideas={ideas} value={idea} onChange={setIdea} />
      </Group>
      {left === null
        ? <Button kind="secondary" label={label("urgeTimerStart")} onPress={() => setLeft(URGE_SECONDS)} icon={<Timer size={18} color={colors.indigo} />} />
        : (
          <View style={styles.timer} accessible accessibilityLiveRegion="polite" accessibilityLabel={left > 0 ? t(lang(), "urgeTimerLeft", { time: clock }) : label("urgeTimerDone")}>
            {left > 0
              ? <Num weight={700} color={colors.goldText} style={styles.clock}>{clock}</Num>
              : <Txt weight={600} color={colors.goldText}>{label("urgeTimerDone")}</Txt>}
          </View>
        )}
      <Txt size="meta" color={colors.muted}>{label("zaidOfflineNote")}</Txt>
    </Sheet>
  );
}

// After a slip (already saved): when, where and how it felt (one tap each,
// all optional), and Zayd's ideas for that feeling; the pick is kept.
export function SlipSheet({ habit, logs, onSave, onClose }) {
  const [when, setWhen] = useState(null);
  const [where, setWhere] = useState(null);
  const [feel, setFeel] = useState(null);
  const [instead, setInstead] = useState(null);
  const [saving, setSaving] = useState(false);
  const ideas = insteadIdeas(habit, logs, { when, feel });
  const save = async () => {
    setSaving(true);
    await onSave({ when, where, feel, instead });
    setSaving(false);
    onClose();
  };
  return (
    <Sheet
      kicker={localizeTitle(habit.title, lang())}
      title={label("slipTitle")}
      lead={label("slipLead")}
      onClose={onClose}
      footer={<Button label={label("slipSave")} onPress={save} busy={saving} icon={<Sprout size={18} color={colors.dawnInk} />} />}
    >
      <Group title={label("slipWhenLabel")}>
        <Chips values={URGE_TIMES} value={when} onChange={setWhen} labelOf={(value) => label(`habitAnchor_${value}`)} allowNone noneLabel={label("slipWhenUnknown")} />
      </Group>
      <Group title={label("slipWhereLabel")}>
        <Chips values={URGE_PLACES} value={where} onChange={setWhere} labelOf={(value) => label(`urgePlace_${value}`)} />
      </Group>
      <Group title={label("slipFeelLabel")}>
        <Chips values={URGE_FEELINGS} value={feel} onChange={setFeel} labelOf={(value) => label(`urgeFeel_${value}`)} />
      </Group>
      <View style={styles.zaidBox}>
        <Row style={{ gap: 6 }}>
          <Lightbulb size={16} color={colors.indigo} />
          <Txt size="meta" weight={700} color={colors.indigo}>{label("zaidKicker")}</Txt>
        </Row>
        <Txt>{when ? t(lang(), "zaidInsteadWhen", { when: label(`habitAnchor_${when}`) }) : label("zaidInsteadLine")}</Txt>
        <IdeaRows ideas={ideas} value={instead} onChange={(idea) => setInstead(instead === idea ? null : idea)} />
        <Txt size="meta" color={colors.muted}>{label("zaidPickHint")}</Txt>
        <Txt size="meta" color={colors.muted}>{label("zaidOfflineNote")}</Txt>
      </View>
    </Sheet>
  );
}

const styles = styleSheet(() => ({
  flex: { flex: 1 },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 12, ...shadow },
  big: { fontSize: 28, lineHeight: 40 },
  menu: { width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.control },
  zaid: { gap: 8, padding: 12, borderRadius: radius.control, backgroundColor: colors.indigoSoft, alignItems: "flex-start" },
  zaidBox: { gap: 10, padding: 12, borderRadius: radius.control, backgroundColor: colors.indigoSoft },
  hint: { gap: 10, padding: 12, borderRadius: radius.control, backgroundColor: colors.indigoSoft, alignItems: "flex-start" },
  switch: { gap: 4, padding: 4, borderRadius: radius.control + 4, backgroundColor: colors.indigoSoft },
  switchItem: { flex: 1, minHeight: 48, borderRadius: radius.control, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 6 },
  switchOn: { backgroundColor: colors.surface },
  chips: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 48, paddingHorizontal: 14, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  chipOn: { borderColor: colors.indigo, backgroundColor: colors.surface },
  idea: { minHeight: 56, flexDirection: "row-reverse", alignItems: "center", gap: 12, padding: 12, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface },
  ideaOn: { borderColor: colors.indigo },
  box: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.hairline, alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: colors.dawnAction, borderColor: colors.dawnAction },
  timer: { minHeight: 56, alignItems: "center", justifyContent: "center", padding: 12, borderRadius: radius.control, backgroundColor: colors.goldSoft },
  clock: { fontSize: 28, lineHeight: 36 },
}));
