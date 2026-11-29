import { inferTaskIcon } from "./taskIcons.js";

const keyFor = (title) => String(title || "").toLowerCase().normalize("NFKC").replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const defaults = {
  study: ["high", 60], coding: ["high", 60], fitness: ["high", 60],
  quran: ["low", 20], prayer: ["low", 20], book: ["medium", 20],
  cleaning: ["low", 15], shower: ["low", 15], meal: ["low", 30],
  email: ["low", 20], call: ["low", 15], writing: ["high", 45],
  work: ["medium", 60], meeting: ["medium", 30], shopping: ["low", 45],
};

export function suggestTaskSetup(title, tasks = [], targetDate) {
  const key = keyFor(title);
  if (key.length < 3) return null;
  const matches = tasks.filter((task) => keyFor(task.title) === key && task.status !== "cancelled" && (!targetDate || !task.scheduled_date || task.scheduled_date <= targetDate));
  const measured = matches.filter((task) => task.status === "completed" && Number(task.actual_minutes) > 0);
  const latest = [...matches].sort((a, b) => String(b.created_date || b.scheduled_date || "").localeCompare(String(a.created_date || a.scheduled_date || "")))[0];
  const fallback = defaults[inferTaskIcon(title)];
  if (!latest && !fallback) return null;
  const duration = measured.length ? measured.reduce((sum, task) => sum + Number(task.actual_minutes), 0) / measured.length : Number(latest?.duration_minutes) || fallback?.[1] || 30;
  return {
    duration: Math.max(5, Math.min(480, Math.round(duration / 5) * 5)),
    energy: latest?.energy_required || fallback?.[0] || "medium",
    source: measured.length ? "measured" : latest ? "history" : "type",
    samples: measured.length || matches.length,
  };
}
