import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { t } from "@/lib/i18n";
import { inferTaskIcon } from "@/lib/taskIcons";
import { ArrowDownToLine, CalendarDays, Plus, Repeat2, Sparkles, X } from "../icons";
import { ArrowForward } from "../directionIcons";
import { colors, radius, shadow } from "../theme";
import { Button, Row, Txt } from "../ui";
import { dayTitle, formatDuration } from "./format";
import { taskLook } from "./Timeline";
import { lang, styleSheet } from "../lang";

const roundDuration = (value) => Math.max(5, Math.round(Number(value || 30) / 5) * 5);

// «n من المهام من أيام سابقة تنتظر قرارك · راجعها الآن» (Now, today only).
export function NowWaiting({ count, onOpen }) {
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" style={({ pressed }) => [styles.waiting, pressed && { opacity: 0.8 }]}>
      <CalendarDays size={18} color={colors.goldText} />
      <Txt style={[styles.flex, styles.small14]}>{t(lang(), "nowWaiting", { count })}</Txt>
      <Txt size="meta" weight={700} color={colors.green}>{t(lang(), "nowWaitingOpen")}</Txt>
      <ArrowForward size={16} color={colors.green} />
    </Pressable>
  );
}

// «مرحبًا بعودتك» (the website's OverdueReview): each task left from an
// earlier day gets «اليوم» / «غدًا» / «إسقاط»; «أبقِ الأهم فقط» decides for
// all of them from today's free time. It is a secondary button here: the
// screen's one gold action stays «ابنِ مسار اليوم» (DESIGN.md).
export function OverdueReview({ day, onDismiss }) {
  const { overdue } = day;
  if (!overdue.count) return null;
  const visible = overdue.tasks.slice(0, 6);
  const hidden = overdue.count - visible.length;
  const busy = day.taskBusy;
  return (
    <View style={styles.card}>
      <Row style={styles.head}>
        <View style={[styles.badge, { backgroundColor: colors.goldSoft }]}><CalendarDays size={19} color={colors.gold} /></View>
        <View style={[styles.flex, { gap: 2 }]}>
          <Txt weight={700}>{t(lang(), "welcomeBackTitle")}</Txt>
          <Txt size="meta" color={colors.muted}>{t(lang(), "welcomeBackBody", { count: overdue.count, minutes: formatDuration(overdue.minutes) })}</Txt>
        </View>
        <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel={t(lang(), "close")} style={styles.close}>
          <X size={18} color={colors.muted} />
        </Pressable>
      </Row>
      {visible.map((task) => (
        <View key={task.id} style={styles.row} accessible={false}>
          <View style={{ gap: 2 }}>
            <Txt weight={600} style={styles.small14} numberOfLines={2}>{task.title}</Txt>
            <Txt size="meta" color={colors.muted}>{`${t(lang(), "overdueFrom", { date: dayTitle(task.scheduled_date) })} · ${formatDuration(roundDuration(task.duration_minutes))}`}</Txt>
          </View>
          <Row style={styles.actions} accessibilityLabel={task.title}>
            {[["today", "overdueToday"], ["tomorrow", "overdueTomorrow"], ["drop", "overdueDrop"]].map(([action, key]) => (
              <Pressable
                key={action}
                disabled={busy}
                onPress={() => day.resolveOverdue([{ task, action }])}
                accessibilityRole="button"
                accessibilityLabel={`${t(lang(), key)}: ${task.title}`}
                accessibilityState={{ disabled: busy }}
                style={({ pressed }) => [styles.action, busy && styles.disabled, pressed && { opacity: 0.7 }]}
              >
                <Txt size="meta" weight={700} color={action === "drop" ? colors.muted : colors.ink}>{t(lang(), key)}</Txt>
              </Pressable>
            ))}
          </Row>
        </View>
      ))}
      {hidden > 0 && <Txt size="meta" color={colors.muted}>{t(lang(), "overdueMore", { count: hidden })}</Txt>}
      <Button kind="secondary" label={t(lang(), "keepEssentialOnly")} onPress={day.keepEssential} busy={busy} icon={<Sparkles size={16} color={colors.indigo} />} />
    </View>
  );
}

function TaskRow({ title, category, line, busy, label, Icon, onPress }) {
  const look = taskLook(inferTaskIcon(title, category), "task");
  return (
    <Row style={styles.item}>
      <View style={[styles.itemIcon, { backgroundColor: look.soft }]}><look.Icon size={18} color={look.color} /></View>
      <View style={[styles.flex, { gap: 2 }]}>
        <Txt weight={600} style={styles.small14} numberOfLines={2}>{title}</Txt>
        <Txt size="meta" color={colors.muted}>{line}</Txt>
      </View>
      <Pressable onPress={onPress} disabled={busy} accessibilityRole="button" accessibilityLabel={`${label}: ${title}`} accessibilityState={{ disabled: busy, busy }} style={({ pressed }) => [styles.itemButton, pressed && { opacity: 0.7 }]}>
        {busy ? <ActivityIndicator size="small" color={colors.indigo} /> : <Icon size={18} color={colors.indigo} />}
      </Pressable>
    </Row>
  );
}

// «لم تُنجز اليوم» while tomorrow is prepared: the same tasks move, no copies.
export function CarryOverTasks({ day }) {
  const tasks = day.carryTasks;
  if (!tasks.length) return null;
  return (
    <View style={styles.section}>
      <Row style={styles.head}>
        <View style={[styles.badge, { backgroundColor: colors.blueSoft }]}><Repeat2 size={18} color={colors.blue} /></View>
        <View style={[styles.flex, { gap: 2 }]}>
          <Txt size="meta" color={colors.muted}>{t(lang(), "carryDescription")}</Txt>
          <Txt weight={700}>{t(lang(), "carryTitle")}</Txt>
        </View>
      </Row>
      {tasks.length > 1 && (
        <Button kind="secondary" label={t(lang(), "carryMoveAll", { count: tasks.length })} onPress={() => day.carryOver(tasks)} busy={day.taskBusy} icon={<ArrowDownToLine size={16} color={colors.indigo} />} />
      )}
      {tasks.map((task) => (
        <TaskRow
          key={task.id}
          title={task.title}
          category={task.category}
          line={`${formatDuration(roundDuration(task.duration_minutes))} · ${t(lang(), "overdueFrom", { date: dayTitle(task.scheduled_date) })}`}
          busy={day.taskBusy}
          label={t(lang(), "carryMove")}
          Icon={ArrowDownToLine}
          onPress={() => day.carryOver([task])}
        />
      ))}
    </View>
  );
}

// «هل تعود هذه المهام غدًا؟» (ذاكرة بكور): tasks that keep coming back,
// with the time they really took.
export function TaskSuggestions({ day }) {
  if (!day.suggestions.length) return null;
  return (
    <View style={styles.section}>
      <Row style={styles.head}>
        <View style={[styles.badge, { backgroundColor: colors.blueSoft }]}><Repeat2 size={18} color={colors.blue} /></View>
        <View style={[styles.flex, { gap: 2 }]}>
          <Txt size="meta" color={colors.muted}>{t(lang(), "bakoorMemory")}</Txt>
          <Txt weight={700}>{t(lang(), "tomorrowSuggestions")}</Txt>
        </View>
      </Row>
      {day.suggestions.map((suggestion) => (
        <TaskRow
          key={suggestion.key}
          title={suggestion.source.title}
          category={suggestion.source.category}
          line={`${formatDuration(suggestion.suggestedDuration)} · ${t(lang(), "seenBefore", { value: suggestion.occurrenceCount })}`}
          busy={day.accepting === suggestion.key}
          label={t(lang(), "addSuggestion")}
          Icon={Plus}
          onPress={() => day.acceptSuggestion(suggestion)}
        />
      ))}
    </View>
  );
}

const styles = styleSheet(() => ({
  flex: { flex: 1 },
  small14: { fontSize: 14, lineHeight: 22 },
  waiting: { flexDirection: "row-reverse", alignItems: "center", gap: 8, minHeight: 56, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.card, borderWidth: 1, borderColor: colors.goldEdge, backgroundColor: colors.goldSoft },
  card: { gap: 12, padding: 16, borderRadius: radius.card, backgroundColor: colors.surface, ...shadow },
  head: { gap: 12, alignItems: "flex-start" },
  badge: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  close: { width: 48, height: 48, marginTop: -8, marginLeft: -8, alignItems: "center", justifyContent: "center" },
  row: { gap: 8, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  actions: { gap: 8 },
  action: { flex: 1, minHeight: 48, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  disabled: { opacity: 0.5 },
  section: { gap: 12, paddingTop: 24, borderTopWidth: 1, borderTopColor: colors.hairline },
  item: { gap: 12, minHeight: 64, padding: 8, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface },
  itemIcon: { width: 36, height: 36, borderRadius: radius.control, alignItems: "center", justifyContent: "center" },
  itemButton: { width: 48, height: 48, borderRadius: radius.control, alignItems: "center", justifyContent: "center", backgroundColor: colors.indigoSoft },
}));
