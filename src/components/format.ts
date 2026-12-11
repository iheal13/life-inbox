import type { Priority } from "@/lib/types";

export const PRIORITY_LABEL: Record<Priority, string> = { alta: "Alta", media: "Media", baja: "Baja" };

const dayFmt = new Intl.DateTimeFormat("es", { weekday: "short", day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat("es", { hour: "numeric", minute: "2-digit" });
const fullFmt = new Intl.DateTimeFormat("es", { day: "numeric", month: "long", year: "numeric" });

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function formatDue(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const diff = Math.round((startOfDay(d).getTime() - startOfDay(now).getTime()) / 864e5);
  const time = timeFmt.format(d);
  if (diff === 0) return `hoy ${time}`;
  if (diff === 1) return `mañana ${time}`;
  if (diff === -1) return `ayer ${time}`;
  return `${dayFmt.format(d)} ${time}`;
}

export function formatDate(iso: string): string {
  return fullFmt.format(new Date(iso));
}

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 60) return "ahora";
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  const d = Math.floor(s / 86400);
  if (d < 30) return `hace ${d} d`;
  if (d < 365) return `hace ${Math.floor(d / 30)} mes${Math.floor(d / 30) > 1 ? "es" : ""}`;
  return `hace ${Math.floor(d / 365)} año${Math.floor(d / 365) > 1 ? "s" : ""}`;
}
