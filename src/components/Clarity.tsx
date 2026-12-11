"use client";

import { AnimatePresence, motion } from "motion/react";
import { AlarmClock, Check, Flame, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { ACTIONABLE, normalize } from "@/lib/classifier";
import { ALL_COLORS } from "@/lib/palette";
import type { LifeInbox } from "@/lib/useLifeInbox";
import type { Category, Priority, Thought } from "@/lib/types";
import { formatDue, PRIORITY_LABEL, timeAgo } from "./format";

type GroupBy = "categoria" | "tema" | "prioridad";
const PRIO_ORDER: Record<Priority, number> = { alta: 0, media: 1, baja: 2 };

export default function Clarity({ inbox, onOpen }: { inbox: LifeInbox; onOpen: (t: Thought) => void }) {
  const [q, setQ] = useState("");
  const [groupBy, setGroupBy] = useState<GroupBy>("categoria");
  const [showDone, setShowDone] = useState(false);
  const [prio, setPrio] = useState<Priority | null>(null);
  const [now] = useState(() => Date.now());

  const catById = useMemo(() => new Map(inbox.categories.map((c) => [c.id, c])), [inbox.categories]);

  const filtered = useMemo(() => {
    const nq = normalize(q.trim());
    return inbox.thoughts
      .filter((t) => showDone || !t.done)
      .filter((t) => !prio || t.priority === prio)
      .filter((t) => !nq || normalize(t.content + " " + t.topics.join(" ")).includes(nq))
      .sort((a, b) => PRIO_ORDER[a.priority] - PRIO_ORDER[b.priority] || b.created_at.localeCompare(a.created_at));
  }, [inbox.thoughts, q, showDone, prio]);

  const upcoming = useMemo(
    () =>
      inbox.thoughts
        .filter((t) => t.due_at && !t.done)
        .sort((a, b) => a.due_at!.localeCompare(b.due_at!))
        .slice(0, 12),
    [inbox.thoughts],
  );

  const groups = useMemo(() => {
    const m = new Map<string, { key: string; title: string; color: string; category?: Category; items: Thought[] }>();
    const add = (key: string, title: string, color: string, t: Thought, category?: Category) => {
      if (!m.has(key)) m.set(key, { key, title, color, category, items: [] });
      m.get(key)!.items.push(t);
    };
    for (const t of filtered) {
      const c = catById.get(t.category_id);
      if (groupBy === "categoria" && c) add(c.id, c.name, c.color, t, c);
      else if (groupBy === "tema") t.topics.forEach((tp) => add(tp, tp, "#a8b4ff", t));
      else if (groupBy === "prioridad")
        add(t.priority, `Prioridad ${PRIORITY_LABEL[t.priority].toLowerCase()}`, { alta: "#eb6263", media: "#d28e05", baja: "#338ced" }[t.priority], t);
    }
    const list = [...m.values()];
    if (groupBy === "prioridad") list.sort((a, b) => PRIO_ORDER[a.key as Priority] - PRIO_ORDER[b.key as Priority]);
    else list.sort((a, b) => b.items.length - a.items.length);
    return list;
  }, [filtered, groupBy, catById]);

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-8">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">Claridad</h2>
            <p className="mt-1 text-sm text-ink-2">Tu mente, ordenada sola. Ajusta lo que quieras, cuando quieras.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="glass flex items-center gap-2 rounded-full px-3.5 py-2">
              <Search size={15} className="text-ink-3" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar…"
                className="w-40 bg-transparent text-sm outline-none placeholder:text-ink-3"
              />
            </div>
            <Segmented
              value={groupBy}
              onChange={(v) => setGroupBy(v as GroupBy)}
              options={[
                ["categoria", "Categoría"],
                ["tema", "Tema"],
                ["prioridad", "Prioridad"],
              ]}
            />
            <Segmented
              value={prio ?? "todas"}
              onChange={(v) => setPrio(v === "todas" ? null : (v as Priority))}
              options={[
                ["todas", "Todas"],
                ["alta", "Alta"],
                ["media", "Media"],
                ["baja", "Baja"],
              ]}
            />
            <button
              onClick={() => setShowDone((s) => !s)}
              className={`rounded-full border px-3.5 py-2 text-xs transition ${showDone ? "border-white/20 bg-white/10 text-ink" : "border-hairline text-ink-2 hover:text-ink"}`}
            >
              {showDone ? "Ocultar completados" : "Ver completados"}
            </button>
          </div>
        </header>

        {upcoming.length > 0 && (
          <section className="mb-8">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-medium text-ink-2">
              <AlarmClock size={15} /> Próximo
            </h3>
            <div className="scroll-thin -mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
              {upcoming.map((t) => {
                const c = catById.get(t.category_id);
                const overdue = new Date(t.due_at!).getTime() < now;
                return (
                  <button
                    key={t.id}
                    onClick={() => onOpen(t)}
                    className="glass w-60 shrink-0 rounded-2xl p-4 text-left transition hover:border-white/15"
                  >
                    <p className={`mb-2 text-xs font-medium ${overdue ? "text-[#eb6263]" : "text-[#a8b4ff]"}`}>
                      {overdue ? "Vencido · " : ""}
                      {formatDue(t.due_at!)}
                    </p>
                    <p className="line-clamp-2 text-sm text-ink">{t.content}</p>
                    {c && (
                      <p className="mt-2 flex items-center gap-1.5 text-[11px] text-ink-3">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: c.color }} />
                        {c.name}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {groups.length === 0 ? (
          <p className="py-24 text-center text-ink-3">
            {inbox.thoughts.length ? "Nada coincide con estos filtros." : "Aún no hay pensamientos. Ve a Capturar y suelta el primero."}
          </p>
        ) : (
          <div className="columns-1 gap-4 md:columns-2 xl:columns-3">
            {groups.map((g) => (
              <GroupCard key={g.key} group={g} inbox={inbox} catById={catById} onOpen={onOpen} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function GroupCard({
  group,
  inbox,
  catById,
  onOpen,
}: {
  group: { key: string; title: string; color: string; category?: Category; items: Thought[] };
  inbox: LifeInbox;
  catById: Map<string, Category>;
  onOpen: (t: Thought) => void;
}) {
  const [picker, setPicker] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(group.title);
  const cat = group.category;
  const [limit, setLimit] = useState(8);

  return (
    <motion.section
      layout="position"
      className="glass relative mb-4 break-inside-avoid rounded-3xl p-4"
      style={{ boxShadow: `inset 0 1px 0 ${group.color}22` }}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-24 rounded-t-3xl opacity-60"
        style={{ background: `radial-gradient(60% 100% at 0% 0%, ${group.color}22, transparent)` }}
      />
      <header className="relative mb-3 flex items-center gap-2.5">
        <button
          onClick={() => cat && setPicker((p) => !p)}
          className={`h-3.5 w-3.5 rounded-full ring-2 ring-transparent transition ${cat ? "hover:ring-white/30" : "cursor-default"}`}
          style={{ background: group.color, boxShadow: `0 0 12px ${group.color}` }}
          aria-label={cat ? `Cambiar color de ${group.title}` : undefined}
          title={cat ? "Cambiar color" : undefined}
        />
        {editing && cat ? (
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => {
              setEditing(false);
              if (name.trim() && name !== cat.name) inbox.updateCategory(cat.id, { name: name.trim() });
            }}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            className="flex-1 bg-transparent font-medium outline-none"
          />
        ) : (
          <h3
            className="flex-1 font-medium text-ink"
            onDoubleClick={() => cat && setEditing(true)}
            title={cat ? "Doble clic para renombrar" : undefined}
          >
            {group.title}
          </h3>
        )}
        <span className="text-xs tabular-nums text-ink-3">{group.items.length}</span>
      </header>

      <AnimatePresence>
        {picker && cat && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="relative mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-hairline bg-black/30 p-3"
          >
            {ALL_COLORS.map((col) => (
              <button
                key={col}
                onClick={() => {
                  inbox.updateCategory(cat.id, { color: col });
                  setPicker(false);
                }}
                className="h-6 w-6 rounded-full transition hover:scale-110"
                style={{ background: col, outline: col === cat.color ? "2px solid white" : "none", outlineOffset: 2 }}
                aria-label={`Color ${col}`}
              />
            ))}
            <label className="relative h-6 w-6 cursor-pointer overflow-hidden rounded-full border border-dashed border-white/30" title="Color personalizado">
              <input
                type="color"
                value={cat.color}
                onChange={(e) => inbox.updateCategory(cat.id, { color: e.target.value })}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </label>
          </motion.div>
        )}
      </AnimatePresence>

      <ul className="relative space-y-1">
        {group.items.slice(0, limit).map((t) => {
          const c = catById.get(t.category_id);
          const actionable = c && ACTIONABLE.has(c.key);
          return (
            <li key={t.id} className="group flex items-start gap-2.5 rounded-xl px-2 py-2 transition hover:bg-white/[0.04]">
              {actionable ? (
                <button
                  onClick={() => inbox.updateThought(t.id, { done: !t.done })}
                  className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border transition"
                  style={{ borderColor: t.done ? "#0aac23" : "rgba(255,255,255,.25)", background: t.done ? "#0aac23" : "transparent" }}
                  aria-label={t.done ? "Marcar como pendiente" : "Marcar como completado"}
                >
                  {t.done && <Check size={11} strokeWidth={3} className="text-black" />}
                </button>
              ) : (
                <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: c?.color ?? group.color }} />
              )}
              <button onClick={() => onOpen(t)} className="min-w-0 flex-1 text-left">
                <p className={`text-sm leading-snug ${t.done ? "text-ink-3 line-through" : "text-ink"}`}>{t.content}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-ink-3">
                  {t.priority === "alta" && !t.done && (
                    <span className="flex items-center gap-0.5 text-[#f18a59]">
                      <Flame size={11} /> Alta
                    </span>
                  )}
                  {t.due_at && <span className="text-[#a8b4ff]">{formatDue(t.due_at)}</span>}
                  <span>{t.topics.join(" · ")}</span>
                  <span>{timeAgo(t.created_at)}</span>
                </p>
              </button>
            </li>
          );
        })}
      </ul>
      {group.items.length > limit && (
        <button onClick={() => setLimit((l) => l + 20)} className="relative mt-1 px-2 text-xs text-ink-3 hover:text-ink">
          Ver {group.items.length - limit} más
        </button>
      )}
    </motion.section>
  );
}

function Segmented({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <div className="glass inline-flex rounded-full p-0.5">
      {options.map(([v, label]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          className={`relative rounded-full px-3 py-1.5 text-xs transition ${value === v ? "text-ink" : "text-ink-3 hover:text-ink-2"}`}
        >
          {value === v && (
            <motion.span layoutId={`seg-${options.map((o) => o[0]).join("")}`} className="absolute inset-0 rounded-full bg-white/10" />
          )}
          <span className="relative">{label}</span>
        </button>
      ))}
    </div>
  );
}
