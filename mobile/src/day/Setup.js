import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from "react-native";
import { t } from "@/lib/i18n";
import { bookingAroundPrayers, crossesMidnight, normalizeRecurrenceKey, taskBelongsToDate, timeToMinutes, validDayBounds } from "@/lib/dayPath";
import { parseQuickTask } from "@/lib/quickAdd";
import { LINK_OFFSETS, planningHelperMessage } from "@/lib/planOptions";
import { suggestTaskSetup } from "@/lib/taskAssist";
import { inferTaskCategory, inferTaskIcon } from "@/lib/taskIcons";
import { BedDouble, BrainCircuit, Check, ChevronDown, Clock3, Link2, Lock, Minus, MoonStar, Plus, SlidersHorizontal, Target, WandSparkles, X, Zap } from "../icons";
import { ArrowForward } from "../directionIcons";
import { taskLook } from "./Timeline";
import TimeField from "../TimeField";
import VoiceButton from "../Voice";
import { CarryOverTasks, OverdueReview, TaskSuggestions } from "./TaskCarry";
import { formatDuration } from "./format";
import { colors, fonts, radius, shadow } from "../theme";
import { Num, Row, Txt } from "../ui";
import { lang, styleSheet } from "../lang";

const ENERGY = ["low", "medium", "high"];
const QUICK_DURATIONS = [15, 30, 45, 60, 90];
const MINIMUM_DURATIONS = [5, 10, 15, 20, 30, 45];
const TASK_ANCHORS = ["flexible", "after_fajr", "after_dhuhr", "after_asr", "after_maghrib", "after_isha"];
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const anchorLabel = (value) => t(lang(), value === "flexible" ? "taskAnchorAny" : `habitAnchor_${value}`);

// «إعداد يومك» (the website's step 1, TaskComposer + the day's bounds): what
// the person wants done today, in one line or with details, and the times
// they book themselves; then «ابنِ مسار اليوم».
export default function Setup({ day, onBuild, onSleep = null, incoming = null, onIncomingUsed = null }) {
  const tasks = day.data.tasks.filter((task) => taskBelongsToDate(task, day.date, day.today));
  const fixed = day.data.blocks.filter((block) => block.start_time && block.end_time && block.generated_by !== "zayd" && !block.source_task_id && (!block.scheduled_date || block.scheduled_date === day.date));
  const count = tasks.length + fixed.length;
  const boundsValid = validDayBounds(day.dayStart, day.dayEnd);
  // «مرحبًا بعودتك» can be closed for this visit (the website's overdueDismissed).
  const [overdueClosed, setOverdueClosed] = useState(false);
  return (
    <View style={styles.page}>
      {!overdueClosed && <OverdueReview day={day} onDismiss={() => setOverdueClosed(true)} />}
      <Composer day={day} tasks={tasks} incoming={incoming} onIncomingUsed={onIncomingUsed} />
      <View style={styles.entered}>
        <Row style={styles.enteredHead}>
          <Txt size="meta" weight={700}>{t(lang(), "entered")}</Txt>
          <Txt size="meta" color={colors.muted}>{`${count} ${t(lang(), "blocks")}`}</Txt>
        </Row>
        {tasks.map((task) => <EnteredTask key={task.id} task={task} onRemove={() => day.removeTask(task.id)} />)}
        {fixed.map((block) => <EnteredBlock key={block.id} block={block} />)}
      </View>
      <DayBounds day={day} />
      <PlanningHelper day={day} taskCount={tasks.length} onSleep={onSleep} />
      <CarryOverTasks day={day} />
      <TaskSuggestions day={day} />
      <View style={styles.buildBar}>
        <Pressable
          onPress={onBuild}
          disabled={!count || !boundsValid || !day.timings}
          testID="build-day-path"
          accessibilityRole="button"
          accessibilityState={{ disabled: !count || !boundsValid || !day.timings }}
          style={({ pressed }) => [styles.primary, (!count || !boundsValid || !day.timings) && styles.disabled, pressed && styles.pressed]}
        >
          <Txt weight={700} color={colors.dawnInk} style={styles.buttonText}>{t(lang(), "buildProposal")}</Txt>
          <ArrowForward size={18} color={colors.dawnInk} />
        </Pressable>
        <Txt size="meta" align="center" color={colors.muted}>{`${count} ${t(lang(), "blocks")}`}</Txt>
      </View>
    </View>
  );
}

function Composer({ day, tasks, incoming = null, onIncomingUsed = null }) {
  const [type, setType] = useState("task");
  const [title, setTitle] = useState("");
  const input = useRef(null);
  // Letter W: a task from the app icon's shortcuts or shared from another
  // app fills the name (nothing is saved until «أضف»); «مهمة بالصوت» starts
  // listening (the voice button is mounted again, with autoStart).
  const [voiceStart, setVoiceStart] = useState(0);
  const [listening, setListening] = useState(false);
  useEffect(() => {
    if (!incoming) return;
    setType("task");
    setError("");
    if (incoming.text) setTitle(incoming.text);
    if (incoming.voice) setVoiceStart(incoming.at || Date.now());
    else setTimeout(() => input.current?.focus(), 350);
    onIncomingUsed?.();
  }, [incoming]);
  const [energy, setEnergy] = useState("medium");
  const [duration, setDuration] = useState(30);
  const [anchor, setAnchor] = useState("flexible");
  const [essential, setEssential] = useState(false);
  const [minimumOn, setMinimumOn] = useState(false);
  const [minimumVersion, setMinimumVersion] = useState("");
  const [minimumDuration, setMinimumDuration] = useState(15);
  const [start, setStart] = useState("07:00");
  const [end, setEnd] = useState("07:45");
  const [linked, setLinked] = useState("");
  const [offset, setOffset] = useState(120);
  const [open, setOpen] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // One line is enough: "مراجعة درس 30د بعد العصر" fills the duration and
  // the prayer anchor (the website's parseQuickTask).
  const quick = useMemo(() => (type === "task" ? parseQuickTask(title) : null), [type, title]);
  useEffect(() => {
    if (!quick) return;
    if (quick.duration && quick.durationValid) setDuration(quick.duration);
    if (quick.anchor) setAnchor(quick.anchor);
    if (quick.essential) setEssential(true);
  }, [quick?.duration, quick?.anchor, quick?.essential]);
  const taskTitle = quick ? quick.title : title.trim();
  // «مساعد المهمة»: the duration and energy from the same task done before
  // (its real minutes when recorded), or from its kind.
  const suggestion = useMemo(() => (type === "task" ? suggestTaskSetup(taskTitle, [...day.data.tasks, ...(day.data.doneTasks || [])], day.date) : null), [type, taskTitle, day.data, day.date]);
  const suggestionApplied = suggestion && energy === suggestion.energy && Number(duration) === suggestion.duration;
  const icon = inferTaskIcon(type === "task" ? taskTitle : title, type === "task" ? inferTaskCategory(taskTitle) : "personal", type);
  const { Icon, color } = taskLook(icon, type);
  const startMinute = CLOCK.test(start) ? timeToMinutes(start) : null;
  const endMinute = CLOCK.test(end) ? timeToMinutes(end) : null;
  const booking = type === "fixed" && startMinute !== null && endMinute > startMinute ? bookingAroundPrayers(startMinute, endMinute, day.timings, lang(), { date: day.date, rules: day.rules }) : null;

  const submit = async () => {
    if (!title.trim() || saving) return;
    if (type === "task" && !taskTitle) { setError(t(lang(), "quickTitleMissing")); return; }
    if (type === "task" && quick && !quick.durationValid) { setError(t(lang(), "taskDurationInvalid")); return; }
    if (type === "task" && (!Number.isInteger(Number(duration)) || Number(duration) < 5 || Number(duration) > 480)) { setError(t(lang(), "taskDurationInvalid")); return; }
    if (type === "task" && minimumOn && !minimumVersion.trim()) { setError(t(lang(), "minimumVersionLabel")); return; }
    if (type === "fixed") {
      if (startMinute === null || endMinute === null || endMinute <= startMinute) { setError(t(lang(), "endAfterStart")); return; }
      if (booking && !booking.pieces.length) {
        const prayer = booking.prayers[0];
        setError(t(lang(), "blockOverlapsPrayer", { prayer: prayer.title, start: clockOf(prayer.start), end: clockOf(prayer.end) }));
        return;
      }
    }
    setSaving(true);
    setError("");
    try {
      if (type === "task") {
        await day.addTask({
          title: taskTitle,
          status: "planned",
          category: inferTaskCategory(taskTitle),
          priority: essential ? "essential" : "important",
          preferred_anchor: anchor,
          difficulty: energy === "high" ? "hard" : energy === "low" ? "light" : "medium",
          energy_required: energy,
          duration_minutes: Number(duration),
          scheduled_date: day.date,
          recurrence_key: normalizeRecurrenceKey(taskTitle),
          is_deep_work: energy === "high" && Number(duration) > 120,
          ...(minimumOn ? { minimum_version: minimumVersion.trim(), minimum_duration_minutes: Number(minimumDuration) } : {}),
        });
      } else {
        const task = tasks.find((item) => item.id === linked) || null;
        await day.addBlock({ title: title.trim(), start: startMinute, end: endMinute, link: task ? { task, offset } : null });
      }
      setTitle("");
      setEssential(false);
      setAnchor("flexible");
      setDuration(30);
      setMinimumOn(false);
      setMinimumVersion("");
      setMinimumDuration(15);
    } catch {
      setError(t(lang(), "blockError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.composer}>
      <Row style={styles.tabs} accessibilityRole="tablist">
        {[["task", "flexibleTask", WandSparkles], ["fixed", "reserveTime", Clock3]].map(([value, key, TabIcon]) => {
          const on = type === value;
          return (
            <Pressable key={value} onPress={() => { setType(value); setError(""); }} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.tab, on && styles.tabOn]}>
              <TabIcon size={16} color={on ? colors.surface : colors.muted} />
              <Txt weight={700} color={on ? colors.surface : colors.muted} style={styles.tabText}>{t(lang(), key)}</Txt>
            </Pressable>
          );
        })}
      </Row>

      <View style={styles.field}>
        <Txt weight={600} style={styles.label}>{t(lang(), type === "task" ? "taskName" : "blockName")}</Txt>
        <Row style={styles.inputShell}>
          <Icon size={20} color={color} />
          <TextInput
            ref={input}
            testID="quick-task-input"
            value={title}
            onChangeText={(value) => { setTitle(value); setError(""); }}
            placeholder={t(lang(), type === "task" ? "quickTaskPlaceholder" : "blockPlaceholder")}
            placeholderTextColor={colors.muted}
            returnKeyType="done"
            onSubmitEditing={submit}
            accessibilityLabel={t(lang(), type === "task" ? "taskName" : "blockName")}
            style={styles.input}
          />
          <VoiceButton key={voiceStart} autoStart={voiceStart > 0} value={title} onText={(value) => { setTitle(value); setError(""); }} onError={setError} onListening={setListening} />
        </Row>
        {listening && <Txt size="meta" color={colors.indigo} accessibilityLiveRegion="polite">{t(lang(), "voiceListening")}</Txt>}
        {quick && (quick.duration || quick.anchor || quick.essential) && (
          <Row style={styles.quickChips} accessibilityLiveRegion="polite">
            {quick.duration && <Chip icon={<Clock3 size={13} color={quick.durationValid ? colors.indigo : colors.coral} />} label={formatDuration(quick.duration)} invalid={!quick.durationValid} />}
            {quick.anchor && <Chip icon={<MoonStar size={13} color={colors.indigo} />} label={t(lang(), `habitAnchor_${quick.anchor}`)} />}
            {quick.essential && <Chip icon={<Target size={13} color={colors.indigo} />} label={t(lang(), "taskEssential")} />}
          </Row>
        )}
      </View>

      {suggestion && (
        <Row style={styles.helper} accessibilityLiveRegion="polite">
          <BrainCircuit size={19} color={colors.indigo} />
          <View style={styles.flex}>
            <Txt weight={700} style={styles.small14}>{t(lang(), "taskHelperTitle")}</Txt>
            <Txt size="meta" color={colors.muted}>{t(lang(), `taskHelper_${suggestion.source}`, { count: suggestion.samples })}</Txt>
            <Txt size="meta" weight={700}>{`${formatDuration(suggestion.duration)} · ${t(lang(), suggestion.energy)}`}</Txt>
          </View>
          <Pressable onPress={() => { setDuration(suggestion.duration); setEnergy(suggestion.energy); }} disabled={suggestionApplied} accessibilityRole="button" accessibilityState={{ disabled: Boolean(suggestionApplied) }} style={[styles.helperButton, suggestionApplied && styles.disabled]}>
            {suggestionApplied ? <Check size={15} color={colors.indigo} /> : <WandSparkles size={15} color={colors.indigo} />}
            <Txt size="meta" weight={700} color={colors.indigo}>{t(lang(), suggestionApplied ? "taskHelperApplied" : "taskHelperApply")}</Txt>
          </Pressable>
        </Row>
      )}

      {type === "task" ? (
        <View style={styles.details}>
          <Pressable onPress={() => setOpen((value) => !value)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.detailsSummary}>
            <SlidersHorizontal size={16} color={colors.ink} />
            <Txt weight={600} style={styles.small14}>{t(lang(), "quickDetails")}</Txt>
            <Txt size="meta" color={colors.muted} style={styles.flex} numberOfLines={1}>{`${formatDuration(Number(duration) || 0)} · ${anchorLabel(anchor)} · ${t(lang(), energy)}`}</Txt>
            <ChevronDown size={16} color={colors.muted} style={open && { transform: [{ rotate: "180deg" }] }} />
          </Pressable>
          {open && (
            <View style={styles.detailsBody}>
              <Txt weight={600} style={styles.label}>{t(lang(), "requiredEnergy")}</Txt>
              <Row style={styles.segment}>
                {ENERGY.map((value) => (
                  <Pressable key={value} onPress={() => setEnergy(value)} accessibilityRole="button" accessibilityState={{ selected: energy === value }} style={[styles.segmentItem, energy === value && styles.segmentOn]}>
                    <Bolts value={value} />
                    <Txt size="meta" weight={600} color={energy === value ? colors.ink : colors.muted}>{t(lang(), value)}</Txt>
                  </Pressable>
                ))}
              </Row>

              <Txt weight={600} style={styles.label}>{`${t(lang(), "estimatedDuration")} (${t(lang(), "minuteShort")})`}</Txt>
              <View style={styles.stepper}>
                <StepButton icon={<Minus size={19} color={colors.ink} />} label={t(lang(), "decreaseDuration")} disabled={Number(duration) <= 5} onPress={() => setDuration(Math.max(5, (Number(duration) || 30) - 5))} />
                <TextInput value={String(duration)} onChangeText={(value) => setDuration(value.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={3} accessibilityLabel={t(lang(), "estimatedDuration")} style={styles.stepperInput} />
                <StepButton icon={<Plus size={19} color={colors.ink} />} label={t(lang(), "increaseDuration")} disabled={Number(duration) >= 480} onPress={() => setDuration(Math.min(480, (Number(duration) || 30) + 5))} />
              </View>
              <Row style={styles.chips}>
                {QUICK_DURATIONS.map((value) => <Chip key={value} label={formatDuration(value)} on={Number(duration) === value} onPress={() => setDuration(value)} />)}
              </Row>

              <Txt weight={600} style={styles.label}>{t(lang(), "taskAnchorLabel")}</Txt>
              <Row style={styles.chips}>
                {TASK_ANCHORS.map((value) => <Chip key={value} label={anchorLabel(value)} on={anchor === value} onPress={() => setAnchor(value)} />)}
              </Row>

              <Pressable onPress={() => setEssential((value) => !value)} accessibilityRole="switch" accessibilityState={{ checked: essential }} style={[styles.essential, essential && styles.essentialOn]}>
                <Target size={16} color={essential ? colors.goldText : colors.muted} />
                <View style={styles.flex}>
                  <Txt weight={700} style={styles.small14}>{t(lang(), "taskEssential")}</Txt>
                  <Txt size="meta" color={colors.muted}>{t(lang(), "taskEssentialHint")}</Txt>
                </View>
              </Pressable>

              <Pressable onPress={() => setAdvanced((value) => !value)} accessibilityRole="button" accessibilityState={{ expanded: advanced }} style={styles.advancedSummary}>
                <Txt weight={600} color={colors.muted} style={[styles.small14, styles.flex]}>{t(lang(), "taskAdvanced")}</Txt>
                <ChevronDown size={16} color={colors.muted} style={advanced && { transform: [{ rotate: "180deg" }] }} />
              </Pressable>
              {advanced && (
                <View style={{ gap: 8 }}>
                  <Pressable onPress={() => setMinimumOn((value) => !value)} accessibilityRole="switch" accessibilityState={{ checked: minimumOn }} style={[styles.essential, minimumOn && styles.essentialOn]}>
                    <View style={[styles.toggle, minimumOn && styles.toggleOn]}><View style={[styles.knob, minimumOn && styles.knobOn]} /></View>
                    <View style={styles.flex}>
                      <Txt weight={700} style={styles.small14}>{t(lang(), "minimumPlanToggle")}</Txt>
                      <Txt size="meta" color={colors.muted}>{t(lang(), "minimumPlanHint")}</Txt>
                    </View>
                  </Pressable>
                  {minimumOn && (
                    <>
                      <Txt weight={600} style={styles.label}>{t(lang(), "minimumVersionLabel")}</Txt>
                      <TextInput value={minimumVersion} onChangeText={setMinimumVersion} placeholder={t(lang(), "minimumVersionPlaceholder")} placeholderTextColor={colors.muted} style={[styles.inputShell, styles.input]} />
                      <Txt weight={600} style={styles.label}>{t(lang(), "minimumDurationLabel")}</Txt>
                      <Row style={styles.chips}>
                        {MINIMUM_DURATIONS.map((value) => <Chip key={value} label={formatDuration(value)} on={minimumDuration === value} onPress={() => setMinimumDuration(value)} />)}
                      </Row>
                    </>
                  )}
                </View>
              )}
            </View>
          )}
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <Row style={{ gap: 12 }}>
            <ClockField label={t(lang(), "from")} value={start} onChange={setStart} />
            <ClockField label={t(lang(), "to")} value={end} onChange={setEnd} />
          </Row>
          {booking?.prayers.length > 0 && booking.pieces.length > 0 && (
            <Txt size="meta" color={colors.goldText}>{t(lang(), "blockAcrossPrayer", {
              prayers: booking.prayers.map((prayer) => `${prayer.title} (${clockOf(prayer.start)} – ${clockOf(prayer.end)})`).join(t(lang(), "listAnd")),
              pieces: booking.pieces.map((piece) => `${clockOf(piece.start)} – ${clockOf(piece.end)}`).join(t(lang(), "listComma")),
            })}</Txt>
          )}
          {tasks.length > 0 && (
            <View style={styles.link}>
              <Row style={{ gap: 8 }}>
                <Link2 size={17} color={colors.muted} />
                <Txt weight={600} style={styles.label}>{t(lang(), "linkTask")}</Txt>
              </Row>
              <Row style={styles.chips}>
                <Chip label={t(lang(), "noLink")} on={!linked} onPress={() => setLinked("")} />
                {tasks.map((task) => <Chip key={task.id} label={task.title} on={linked === task.id} onPress={() => setLinked(task.id)} />)}
              </Row>
              {!!linked && (
                <>
                  <Txt weight={600} style={styles.label}>{t(lang(), "startsAfter")}</Txt>
                  <Row style={styles.chips}>
                    {LINK_OFFSETS.map(([value, key]) => <Chip key={value} label={t(lang(), key)} on={offset === value} onPress={() => setOffset(value)} />)}
                  </Row>
                </>
              )}
            </View>
          )}
        </View>
      )}

      {error ? <Txt size="meta" color={colors.coral} accessibilityRole="alert">{error}</Txt> : null}
      <Pressable onPress={submit} disabled={saving} accessibilityRole="button" style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
        {saving ? <ActivityIndicator color={colors.dawnInk} /> : <Plus size={18} color={colors.dawnInk} />}
        <Txt weight={700} color={colors.dawnInk} style={styles.buttonText}>{t(lang(), "addToDay")}</Txt>
      </Pressable>
    </View>
  );
}

const clockOf = (minute) => `${String(Math.floor((minute % 1440) / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

function Chip({ label, icon = null, on = false, invalid = false, onPress }) {
  const content = (
    <>
      {icon}
      <Txt size="meta" weight={600} color={invalid ? colors.coral : on ? colors.surface : colors.indigo}>{label}</Txt>
    </>
  );
  if (!onPress) return <Row style={[styles.chip, invalid && styles.chipInvalid]}>{content}</Row>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.chip, styles.chipButton, on && styles.chipOn]}>
      {content}
    </Pressable>
  );
}

export function Bolts({ value, size = 15 }) {
  const count = { low: 1, medium: 2, high: 3 }[value] || 2;
  return (
    <Row style={{ gap: 0 }} accessible accessibilityLabel={`${t(lang(), "requiredEnergy")} ${t(lang(), value)}`}>
      {[1, 2, 3].map((item) => <Zap key={item} size={size} color={item <= count ? colors.gold : colors.hairline} fill={item <= count ? colors.gold : "none"} />)}
    </Row>
  );
}

function StepButton({ icon, label, disabled, onPress }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} style={[styles.stepButton, disabled && styles.disabled]}>
      {icon}
    </Pressable>
  );
}

// A time in setup: the wheel picker (DESIGN.md, Time fields), never typed
// digits in a box.
function ClockField({ label, value, onChange }) {
  return (
    <View style={[styles.flex, { gap: 6 }]}>
      <Txt weight={600} style={styles.label}>{label}</Txt>
      <TimeField label={label} value={value} onChange={onChange} invalid={!CLOCK.test(value)} />
    </View>
  );
}

function EnteredTask({ task, onRemove }) {
  const { Icon } = taskLook(inferTaskIcon(task.title, task.category, "task"), "task");
  return (
    <Row style={styles.item}>
      <Icon size={22} color={colors.indigo} />
      <View style={styles.flex}>
        <Txt weight={700} style={styles.small14} numberOfLines={2}>{task.title}</Txt>
        <Txt size="meta" color={colors.muted}>{formatDuration(task.duration_minutes)}</Txt>
        {task.minimum_version ? <Txt size="meta" color={colors.gold}>{`${task.minimum_version} · ${formatDuration(task.minimum_duration_minutes || 15)}`}</Txt> : null}
      </View>
      <Bolts value={task.energy_required} size={12} />
      <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`${t(lang(), "removeTask")}: ${task.title}`} style={styles.remove}>
        <X size={15} color={colors.muted} />
      </Pressable>
    </Row>
  );
}

function EnteredBlock({ block }) {
  const { Icon } = taskLook(inferTaskIcon(block.title, "personal", block.block_type), "fixed");
  return (
    <Row style={styles.item}>
      <Icon size={22} color={colors.indigo} />
      <View style={styles.flex}>
        <Txt weight={700} style={styles.small14} numberOfLines={2}>{block.title}</Txt>
        <Num size="meta" color={colors.muted}>{`${block.start_time} – ${block.end_time}`}</Num>
      </View>
      <View style={styles.remove}><Lock size={14} color={colors.muted} /></View>
    </Row>
  );
}

// «حدود اليوم والثوابت»: when this day starts and ends (the proposal fits
// inside them); the prayers move with the city's times on their own.
function DayBounds({ day }) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState(day.dayStart);
  const [end, setEnd] = useState(day.dayEnd);
  useEffect(() => { setStart(day.dayStart); setEnd(day.dayEnd); }, [day.dayStart, day.dayEnd]);
  const apply = (nextStart, nextEnd) => {
    if (CLOCK.test(nextStart) && CLOCK.test(nextEnd) && validDayBounds(nextStart, nextEnd)) day.setBounds(nextStart, nextEnd);
  };
  const shown = `${day.dayStart} – ${day.dayEnd}${crossesMidnight(day.dayStart, day.dayEnd) ? " +1" : ""}`;
  return (
    <View style={styles.fold}>
      <Pressable onPress={() => setOpen((value) => !value)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.foldSummary}>
        <SlidersHorizontal size={19} color={colors.ink} />
        <Txt weight={700} style={[styles.small14, styles.flex]}>{t(lang(), "daySettings")}</Txt>
        <Num size="meta" color={colors.muted}>{shown}</Num>
        <ChevronDown size={17} color={colors.muted} style={open && { transform: [{ rotate: "180deg" }] }} />
      </Pressable>
      {open && (
        <View style={styles.foldBody}>
          <Row style={{ gap: 12 }}>
            <ClockField label={t(lang(), "dayStart")} value={start} onChange={(value) => { setStart(value); apply(value, end); }} />
            <ClockField label={t(lang(), "dayEnd")} value={end} onChange={(value) => { setEnd(value); apply(start, value); }} />
          </Row>
          {crossesMidnight(start, end) && <Txt size="meta" color={colors.muted}>{t(lang(), "dayEndsNextMorning", { time: end })}</Txt>}
          {CLOCK.test(start) && CLOCK.test(end) && !validDayBounds(start, end) && <Txt size="meta" color={colors.coral}>{t(lang(), "dayBoundsInvalid")}</Txt>}
          <Txt size="meta" color={colors.muted}>{t(lang(), "fixedRhythmDescription")}</Txt>
        </View>
      )}
    </View>
  );
}

// «مساعد التخطيط»: one sentence on the day being prepared (the website's
// planning helper).
function PlanningHelper({ day, taskCount, onSleep }) {
  const [open, setOpen] = useState(false);
  const message = planningHelperMessage({ taskCount, timesReady: Boolean(day.timings), full: day.variants?.full });
  return (
    <View style={styles.fold}>
      <Pressable onPress={() => setOpen((value) => !value)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.foldSummary}>
        <BrainCircuit size={19} color={colors.ink} />
        <Txt weight={700} style={[styles.small14, styles.flex]}>{t(lang(), "planningHelperTitle")}</Txt>
        <ChevronDown size={17} color={colors.muted} style={open && { transform: [{ rotate: "180deg" }] }} />
      </Pressable>
      {open && (
        <View style={styles.foldBody}>
          <Txt color={colors.muted} style={styles.small14}>{t(lang(), message.key, message.params)}</Txt>
          {onSleep && (
            <Pressable onPress={onSleep} accessibilityRole="button" style={({ pressed }) => [styles.sleepButton, pressed && { opacity: 0.8 }]}>
              <BedDouble size={17} color={colors.ink} />
              <Txt weight={600} style={styles.small14}>{t(lang(), "navSleep")}</Txt>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = styleSheet(() => ({
  flex: { flex: 1 },
  page: { gap: 24 },
  small14: { fontSize: 14, lineHeight: 22 },
  label: { fontSize: 13, lineHeight: 20 },
  buttonText: { fontSize: 15, lineHeight: 24 },
  composer: { gap: 16 },
  tabs: { height: 46, borderWidth: 1, borderColor: colors.hairline, borderRadius: 14, padding: 3, gap: 4, backgroundColor: colors.surface },
  tab: { flex: 1, height: "100%", borderRadius: 12, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 6 },
  tabOn: { backgroundColor: colors.indigoDeep },
  tabText: { fontSize: 14, lineHeight: 20 },
  field: { gap: 8 },
  inputShell: { minHeight: 50, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface, paddingHorizontal: 14, gap: 10 },
  input: { flex: 1, minWidth: 0, minHeight: 48, fontFamily: fonts[400], fontSize: 16, color: colors.ink, textAlign: "right", writingDirection: "rtl" },
  quickChips: { gap: 6, flexWrap: "wrap" },
  chips: { gap: 8, flexWrap: "wrap" },
  chip: { gap: 4, borderRadius: radius.pill, backgroundColor: colors.indigoSoft, paddingHorizontal: 10, minHeight: 28 },
  chipButton: { minHeight: 36, paddingHorizontal: 12, flexDirection: "row-reverse", alignItems: "center" },
  chipOn: { backgroundColor: colors.indigoDeep },
  chipInvalid: { backgroundColor: colors.coralSoft },
  details: { backgroundColor: colors.surface, borderRadius: radius.card, ...shadow },
  detailsSummary: { minHeight: 50, flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingHorizontal: 16 },
  detailsBody: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  segment: { gap: 8 },
  segmentItem: { flex: 1, minHeight: 56, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, alignItems: "center", justifyContent: "center", gap: 2 },
  segmentOn: { borderColor: colors.gold, backgroundColor: colors.goldSoft },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepButton: { width: 48, height: 48, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, alignItems: "center", justifyContent: "center" },
  stepperInput: { flex: 1, height: 48, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, textAlign: "center", fontFamily: fonts[700], fontSize: 18, color: colors.ink },
  essential: { flexDirection: "row-reverse", alignItems: "center", gap: 10, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, padding: 12 },
  essentialOn: { borderColor: colors.gold, backgroundColor: colors.goldSoft },
  advancedSummary: { flexDirection: "row-reverse", alignItems: "center", minHeight: 44, gap: 8 },
  toggle: { width: 40, height: 24, borderRadius: 12, backgroundColor: colors.hairline, padding: 2, alignItems: "flex-end" },
  toggleOn: { backgroundColor: colors.gold, alignItems: "flex-start" },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.surface },
  knobOn: {},
  add: { minHeight: 48, borderRadius: radius.control, backgroundColor: colors.dawnAction, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, shadowColor: colors.dawnAction, shadowOpacity: 0.38, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.45 },
  entered: { borderTopWidth: 1, borderTopColor: colors.hairline, paddingTop: 24 },
  enteredHead: { justifyContent: "space-between", marginBottom: 4 },
  item: { minHeight: 64, paddingVertical: 12, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline },
  remove: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  sleepButton: { alignSelf: "flex-start", minHeight: 48, flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingHorizontal: 16, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface },
  fold: { backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.hairline },
  foldSummary: { minHeight: 52, flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingHorizontal: 16 },
  foldBody: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  buildBar: { gap: 6 },
  helper: { gap: 10, padding: 12, borderRadius: radius.card, backgroundColor: colors.indigoSoft, alignItems: "flex-start" },
  helperButton: { minHeight: 36, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: colors.surface, flexDirection: "row-reverse", alignItems: "center", gap: 4, alignSelf: "center" },
  link: { gap: 8, paddingTop: 4 },
  primary: { minHeight: 48, borderRadius: radius.control, backgroundColor: colors.dawnAction, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8 },
}));
