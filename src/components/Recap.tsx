"use client";

import { motion } from "motion/react";
import { Award, BookOpen, Brain, CalendarDays, Clock, Compass, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import type { LifeInbox } from "@/lib/useLifeInbox";
import type { Category, Thought } from "@/lib/types";
import { formatDate } from "./format";

type Period = 7 | 30 | 90 | 365 | 0;
const PERIODS: [Period, string][] = [
  [7, "Semana"],
  [30, "Mes"],
  [90, "Trimestre"],
  [365, "Año"],
  [0, "Toda la vida"],
];

// Sequential ramp for the dark surface: near-surface = little, bright = a lot.
const HEAT = ["rgba(255,255,255,0.05)", "#0f4a96", "#1b64be", "#338ced", "#6aabf1", "#b6d5f8"];
const DOW = ["domingos", "lunes", "martes", "miércoles", "jueves", "viernes", "sábados"];
const monthFmt = new Intl.DateTimeFormat("es", { month: "short" });
const monthYearFmt = new Intl.DateTimeFormat("es", { month: "long", year: "numeric" });

export default function Recap({ inbox, onOpen }: { inbox: LifeInbox; onOpen: (t: Thought) => void }) {
  const [period, setPeriod] = useState<Period>(30);
  const [now] = useState(() => Date.now());
  const catById = useMemo(() => new Map(inbox.categories.map((c) => [c.id, c])), [inbox.categories]);

  const data = useMemo(() => {
    const all = inbox.thoughts;
    const first = all.reduce((m, t) => Math.min(m, new Date(t.created_at).getTime()), now);
    const span = period || Math.max(1, Math.ceil((now - first) / 864e5) + 1);
    const start = now - span * 864e5;
    const prevStart = start - span * 864e5;
    const cur = all.filter((t) => new Date(t.created_at).getTime() >= start);
    const prev = period ? all.filter((t) => { const x = new Date(t.created_at).getTime(); return x >= prevStart && x < start; }) : [];
    const keyOf = (t: Thought) => catById.get(t.category_id)?.key;

    const countBy = <K,>(list: Thought[], f: (t: Thought) => K[]) => {
      const m = new Map<K, number>();
      list.forEach((t) => f(t).forEach((k) => m.set(k, (m.get(k) ?? 0) + 1)));
      return m;
    };
    const catCur = countBy(cur, (t) => [t.category_id]);
    const catPrev = countBy(prev, (t) => [t.category_id]);
    const topCur = countBy(cur, (t) => t.topics);
    const topPrev = countBy(prev, (t) => t.topics);

    const achievements = cur.filter((t) => keyOf(t) === "avance" || t.done);
    const learnings = cur.filter((t) => keyOf(t) === "aprendizaje");
    const days = new Set(cur.map((t) => new Date(t.created_at).toDateString()));

    // Streak (consecutive days with at least one capture, ending today or yesterday)
    const allDays = new Set(all.map((t) => new Date(t.created_at).toDateString()));
    let streak = 0;
    const d = new Date(now);
    if (!allDays.has(d.toDateString())) d.setDate(d.getDate() - 1);
    while (allDays.has(d.toDateString())) { streak++; d.setDate(d.getDate() - 1); }

    // Insights
    const insights: { icon: React.ReactNode; text: string }[] = [];
    const cats = [...catCur.entries()].sort((a, b) => b[1] - a[1]);
    if (cats[0]) {
      const c = catById.get(cats[0][0]);
      insights.push({ icon: <Brain size={16} />, text: `Tu mente estuvo dominada por ${c?.name.toLowerCase()}: ${Math.round((cats[0][1] / cur.length) * 100)}% de lo que capturaste.` });
    }
    if (period) {
      let rising: [string, number] | null = null;
      topCur.forEach((n, k) => {
        const delta = n - (topPrev.get(k) ?? 0);
        if (k !== "Personal" && delta >= 2 && (!rising || delta > rising[1])) rising = [k, delta];
      });
      if (rising) insights.push({ icon: <TrendingUp size={16} />, text: `${rising[0]} está ganando espacio: +${rising[1]} pensamientos frente al periodo anterior.` });
      let falling: [string, number] | null = null;
      topPrev.forEach((n, k) => {
        const delta = n - (topCur.get(k) ?? 0);
        if (k !== "Personal" && delta >= 2 && (!falling || delta > falling[1])) falling = [k, delta];
      });
      if (falling) insights.push({ icon: <TrendingDown size={16} />, text: `Pensaste menos en ${(falling[0] as string).toLowerCase()} que antes. ¿Es intencional?` });
    }
    if (cur.length >= 5) {
      const dow = new Array(7).fill(0);
      const hours = { mañana: 0, tarde: 0, noche: 0 };
      cur.forEach((t) => {
        const x = new Date(t.created_at);
        dow[x.getDay()]++;
        const h = x.getHours();
        if (h >= 5 && h < 13) hours.mañana++; else if (h >= 13 && h < 20) hours.tarde++; else hours.noche++;
      });
      const best = dow.indexOf(Math.max(...dow));
      const slot = (Object.entries(hours) as [string, number][]).sort((a, b) => b[1] - a[1])[0][0];
      insights.push({ icon: <Clock size={16} />, text: `Vacías tu mente sobre todo los ${DOW[best]} y por la ${slot}.` });
    }
    const actionable = cur.filter((t) => ["pendiente", "promesa", "recordatorio"].includes(keyOf(t) ?? ""));
    if (actionable.length >= 3) {
      const rate = Math.round((actionable.filter((t) => t.done).length / actionable.length) * 100);
      insights.push({ icon: <Award size={16} />, text: `Cerraste ${rate}% de tus pendientes, promesas y recordatorios.` });
    }
    const ideas = cur.filter((t) => keyOf(t) === "idea").length;
    if (ideas >= 2) insights.push({ icon: <Sparkles size={16} />, text: `Generaste ${ideas} ideas nuevas. Alguna podría merecer un siguiente paso.` });

    // Moments timeline
    const moments = cur
      .filter((t) => ["avance", "recuerdo", "aprendizaje"].includes(keyOf(t) ?? ""))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));

    // Heatmap: weeks ending this week
    const weeks = Math.min(53, Math.max(13, Math.ceil(span / 7)));
    const end = new Date(now); end.setHours(0, 0, 0, 0);
    const gridStart = new Date(end); gridStart.setDate(gridStart.getDate() - end.getDay() - (weeks - 1) * 7);
    const perDay = new Map<string, number>();
    all.forEach((t) => { const k = new Date(t.created_at).toDateString(); perDay.set(k, (perDay.get(k) ?? 0) + 1); });
    const cells: { date: Date; n: number; future: boolean }[] = [];
    for (let i = 0; i < weeks * 7; i++) {
      const x = new Date(gridStart); x.setDate(x.getDate() + i);
      cells.push({ date: x, n: perDay.get(x.toDateString()) ?? 0, future: x > end });
    }

    // Monthly evolution (for longer periods)
    const months: { label: string; n: number; date: Date }[] = [];
    const mCount = Math.min(24, Math.max(6, Math.ceil(span / 30)));
    for (let i = mCount - 1; i >= 0; i--) {
      const m0 = new Date(now); m0.setDate(1); m0.setHours(0, 0, 0, 0); m0.setMonth(m0.getMonth() - i);
      const m1 = new Date(m0); m1.setMonth(m1.getMonth() + 1);
      months.push({ label: monthFmt.format(m0), date: m0, n: all.filter((t) => { const x = new Date(t.created_at); return x >= m0 && x < m1; }).length });
    }

    return { cur, prev, catCur, catPrev, topCur, achievements, learnings, days, streak, insights, moments, cells, weeks, months };
  }, [inbox.thoughts, period, now, catById]);

  const delta = period ? data.cur.length - data.prev.length : null;
  const maxCat = Math.max(1, ...data.catCur.values());
  const topics = [...data.topCur.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const maxTopic = Math.max(1, ...topics.map((t) => t[1]));

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-8">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">Life Recap</h2>
            <p className="mt-1 text-sm text-ink-2">Patrones, intereses, logros y cambios. Así ha evolucionado tu mente.</p>
          </div>
          <div className="glass inline-flex rounded-full p-0.5">
            {PERIODS.map(([p, label]) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`relative rounded-full px-3.5 py-1.5 text-xs transition ${period === p ? "text-ink" : "text-ink-3 hover:text-ink-2"}`}
              >
                {period === p && <motion.span layoutId="period" className="absolute inset-0 rounded-full bg-white/10" />}
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>
        </header>

        {inbox.thoughts.length === 0 ? (
          <p className="py-24 text-center text-ink-3">Tu recap aparecerá cuando empieces a vaciar tu mente.</p>
        ) : (
          <div className="space-y-5">
            {/* Stat tiles */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat icon={<Brain size={16} />} label="Pensamientos capturados" value={data.cur.length}
                sub={delta == null ? `${data.days.size} días activos` : `${delta >= 0 ? "+" : ""}${delta} vs periodo anterior`} />
              <Stat icon={<Award size={16} />} label="Logros y cierres" value={data.achievements.length} sub="Avances + completados" />
              <Stat icon={<BookOpen size={16} />} label="Aprendizajes" value={data.learnings.length} sub="Lecciones guardadas" />
              <Stat icon={<CalendarDays size={16} />} label="Días activos" value={data.days.size} sub={`Racha actual: ${data.streak} día${data.streak === 1 ? "" : "s"}`} />
            </div>

            {/* Insights */}
            {data.insights.length > 0 && (
              <Card title="Lo que tu mente te dice" icon={<Compass size={15} />}>
                <ul className="grid gap-2 md:grid-cols-2">
                  {data.insights.map((ins, i) => (
                    <motion.li
                      key={ins.text}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.06 }}
                      className="flex items-start gap-3 rounded-2xl bg-white/[0.03] px-4 py-3 text-sm text-ink"
                    >
                      <span className="mt-0.5 text-[#a8b4ff]">{ins.icon}</span>
                      {ins.text}
                    </motion.li>
                  ))}
                </ul>
              </Card>
            )}

            <div className="grid gap-5 lg:grid-cols-2">
              <Card title="En qué pensaste" subtitle="Pensamientos por categoría">
                <Bars
                  rows={[...data.catCur.entries()]
                    .sort((a, b) => b[1] - a[1])
                    .map(([id, n]) => {
                      const c = catById.get(id) as Category;
                      const p = data.catPrev.get(id) ?? 0;
                      return {
                        key: id,
                        label: c?.name ?? "—",
                        n,
                        color: c?.color ?? "#888",
                        tip: `${n} de ${data.cur.length} (${Math.round((n / data.cur.length) * 100)}%)${period ? ` · antes: ${p}` : ""}`,
                      };
                    })}
                  max={maxCat}
                />
              </Card>
              <Card title="Temas que dominaron" subtitle="Un pensamiento puede tener varios temas">
                <Bars rows={topics.map(([k, n]) => ({ key: k, label: k, n, color: "#338ced", tip: `${n} pensamientos` }))} max={maxTopic} />
              </Card>
            </div>

            <Card title="Ritmo de tu mente" subtitle={`Capturas por día · últimas ${data.weeks} semanas`}>
              <Heatmap cells={data.cells} weeks={data.weeks} />
            </Card>

            {(period === 0 || period >= 90) && (
              <Card title="Evolución" subtitle="Pensamientos capturados por mes">
                <Area months={data.months} />
              </Card>
            )}

            <Card title="Momentos" subtitle="Avances, recuerdos y aprendizajes del periodo">
              {data.moments.length === 0 ? (
                <p className="py-6 text-center text-sm text-ink-3">Aún no hay momentos en este periodo.</p>
              ) : (
                <Timeline moments={data.moments.slice(0, 30)} catById={catById} onOpen={onOpen} />
              )}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: number; sub: string }) {
  return (
    <div className="glass rounded-3xl p-5">
      <p className="flex items-center gap-2 text-xs text-ink-2">
        <span className="text-[#a8b4ff]">{icon}</span>
        {label}
      </p>
      <motion.p key={value} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-3 text-4xl font-semibold tracking-tight">
        {value}
      </motion.p>
      <p className="mt-1 text-xs text-ink-3">{sub}</p>
    </div>
  );
}

function Card({ title, subtitle, icon, children }: { title: string; subtitle?: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="glass rounded-3xl p-5 sm:p-6">
      <h3 className="flex items-center gap-2 font-medium text-ink">
        {icon && <span className="text-[#a8b4ff]">{icon}</span>}
        {title}
      </h3>
      {subtitle && <p className="mt-0.5 text-xs text-ink-3">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Bars({ rows, max }: { rows: { key: string; label: string; n: number; color: string; tip: string }[]; max: number }) {
  const [hover, setHover] = useState<string | null>(null);
  if (!rows.length) return <p className="py-6 text-center text-sm text-ink-3">Sin datos en este periodo.</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map((r, i) => (
        <li
          key={r.key}
          className="group relative grid grid-cols-[7.5rem_1fr_2rem] items-center gap-3 text-sm"
          onMouseEnter={() => setHover(r.key)}
          onMouseLeave={() => setHover(null)}
        >
          <span className="truncate text-ink-2">{r.label}</span>
          <div className="relative h-4">
            <motion.div
              className="absolute inset-y-0 left-0 rounded-r-[4px] rounded-l-[2px]"
              style={{ background: r.color, opacity: hover && hover !== r.key ? 0.4 : 1 }}
              initial={{ width: 0 }}
              animate={{ width: `${Math.max(2, (r.n / max) * 100)}%` }}
              transition={{ duration: 0.7, delay: i * 0.04, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
          <span className="text-right tabular-nums text-ink">{r.n}</span>
          {hover === r.key && (
            <span className="glass pointer-events-none absolute -top-9 left-32 z-10 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs text-ink">
              <b className="font-medium">{r.label}</b> · {r.tip}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function Heatmap({ cells, weeks }: { cells: { date: Date; n: number; future: boolean }[]; weeks: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...cells.map((c) => c.n));
  const level = (n: number) => (n === 0 ? 0 : Math.min(5, Math.ceil((n / max) * 5)));
  const months: { col: number; label: string }[] = [];
  for (let w = 0; w < weeks; w++) {
    const d = cells[w * 7].date;
    if (w === 0 || d.getDate() <= 7) months.push({ col: w, label: monthFmt.format(d) });
  }
  const dayFmt = new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long" });
  return (
    <div className="relative overflow-x-auto scroll-thin">
      <div className="inline-block min-w-full">
        <div className="relative mb-1 h-4 text-[10px] text-ink-3" style={{ width: weeks * 15 }}>
          {months.map((m) => (
            <span key={m.col} className="absolute" style={{ left: m.col * 15 }}>{m.label}</span>
          ))}
        </div>
        <div className="grid grid-flow-col gap-[3px]" style={{ gridTemplateRows: "repeat(7, 12px)", gridAutoColumns: "12px" }}>
          {cells.map((c, i) => (
            <div
              key={i}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              className="rounded-[3px] transition-transform hover:scale-125"
              style={{ background: c.future ? "transparent" : HEAT[level(c.n)], outline: hover === i ? "1px solid rgba(255,255,255,.6)" : "none" }}
              aria-label={`${dayFmt.format(c.date)}: ${c.n}`}
            />
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between text-[11px] text-ink-3">
          <span className="min-h-4 text-ink-2">
            {hover != null && !cells[hover].future
              ? `${dayFmt.format(cells[hover].date)} · ${cells[hover].n} pensamiento${cells[hover].n === 1 ? "" : "s"}`
              : ""}
          </span>
          <span className="flex items-center gap-1">
            Menos
            {HEAT.map((h) => <span key={h} className="h-2.5 w-2.5 rounded-[3px]" style={{ background: h }} />)}
            Más
          </span>
        </div>
      </div>
    </div>
  );
}

function Area({ months }: { months: { label: string; n: number; date: Date }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 1000;
  const H = 200;
  const pad = { l: 28, r: 12, t: 16, b: 26 };
  const max = Math.max(1, ...months.map((m) => m.n));
  const x = (i: number) => pad.l + (i / Math.max(1, months.length - 1)) * (W - pad.l - pad.r);
  const y = (n: number) => pad.t + (1 - n / max) * (H - pad.t - pad.b);
  const line = months.map((m, i) => `${i ? "L" : "M"}${x(i)},${y(m.n)}`).join(" ");
  const area = `${line} L${x(months.length - 1)},${H - pad.b} L${x(0)},${H - pad.b} Z`;
  const ticks = [0, Math.round(max / 2), max];
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-52 w-full" preserveAspectRatio="none"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (months.length - 1));
          setHover(Math.max(0, Math.min(months.length - 1, i)));
        }}>
        <defs>
          <linearGradient id="area-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#338ced" stopOpacity="0.35" />
            <stop offset="1" stopColor="#338ced" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#303030" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#9c9c9c">{t}</text>
          </g>
        ))}
        <path d={area} fill="url(#area-fill)" />
        <path d={line} fill="none" stroke="#338ced" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {months.map((m, i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="11" fill="#9c9c9c">
            {months.length > 12 && i % 2 ? "" : m.label}
          </text>
        ))}
        {hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="rgba(255,255,255,.3)" vectorEffect="non-scaling-stroke" />
            <circle cx={x(hover)} cy={y(months[hover].n)} r="5" fill="#338ced" stroke="#0c0c14" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </g>
        )}
      </svg>
      {hover != null && (
        <div
          className="glass pointer-events-none absolute top-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs text-ink"
          style={{ left: `${(x(hover) / W) * 100}%`, transform: "translateX(-50%)" }}
        >
          <span className="capitalize">{monthYearFmt.format(months[hover].date)}</span> · {months[hover].n} pensamientos
        </div>
      )}
    </div>
  );
}

function Timeline({ moments, catById, onOpen }: { moments: Thought[]; catById: Map<string, Category>; onOpen: (t: Thought) => void }) {
  const monthOf = (t: Thought) => {
    const m = monthYearFmt.format(new Date(t.created_at));
    return m.charAt(0).toUpperCase() + m.slice(1);
  };
  return (
    <ol className="relative ml-2 border-l border-hairline">
      {moments.map((t, i) => {
        const c = catById.get(t.category_id);
        const m = monthOf(t);
        const header = i === 0 || monthOf(moments[i - 1]) !== m;
        return (
          <li key={t.id} className="relative pl-6">
            {header && <p className="-ml-6 mb-2 mt-4 pl-6 text-xs font-medium text-ink-3 first:mt-0">{m}</p>}
            <span
              className="absolute -left-[5px] top-[22px] h-2.5 w-2.5 rounded-full"
              style={{ background: c?.color, boxShadow: `0 0 10px ${c?.color}`, top: header ? 50 : 14 }}
            />
            <button onClick={() => onOpen(t)} className="mb-1 w-full rounded-xl px-3 py-2 text-left transition hover:bg-white/[0.04]">
              <p className="text-sm text-ink">{t.content}</p>
              <p className="mt-0.5 text-[11px] text-ink-3">{c?.name} · {formatDate(t.created_at)}</p>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
