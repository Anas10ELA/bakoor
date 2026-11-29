import TaskIcon from "@/components/TaskIcon";
import { formatCountdown } from "@/lib/countdown";
import { taskTone } from "@/lib/taskIcons";
import { t } from "@/lib/i18n";

export default function TimeReservoir({ countdown, icon, kind, language, title, compact = false, paused = false, labelKey = "blockTimeRemaining", className = "" }) {
  const percentage = Math.round(countdown.fraction * 100);
  return <div
    className={`time-reservoir ${compact ? "is-compact" : ""} ${className}`}
    data-task-tone={taskTone(icon, kind)}
    data-phase={countdown.completed ? "completed" : countdown.phase || (countdown.remainingSeconds ? "active" : "elapsed")}
    data-paused={paused || undefined}
    style={{ "--remaining-fraction": countdown.fraction }}
    role="progressbar"
    aria-label={`${title}: ${t(language, labelKey)}`}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={percentage}
    aria-valuetext={countdown.completed ? t(language, "nowCompleted") : `${formatCountdown(countdown.remainingSeconds)} ${t(language, labelKey)}`}
  >
    <span className="time-reservoir-track" aria-hidden="true">
      <span className="time-reservoir-fill" />
      {!compact && <span className="time-reservoir-ticks"><i /><i /><i /></span>}
      <span className="time-reservoir-edge" />
    </span>
    <span className="time-reservoir-icon" aria-hidden="true"><TaskIcon icon={icon} size={compact ? 17 : 23} /></span>
  </div>;
}
