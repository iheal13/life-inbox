"use client";

import { motion } from "motion/react";
import { Check, Plus, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { ACTIONABLE } from "@/lib/classifier";
import { related } from "@/lib/connections";
import type { LifeInbox } from "@/lib/useLifeInbox";
import type { Priority, Thought } from "@/lib/types";
import { formatDate, PRIORITY_LABEL, timeAgo } from "./format";

function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 6e4).toISOString().slice(0, 16);
}

export default function ThoughtPanel({
  thought,
  inbox,
  onClose,
  onOpen,
}: {
  thought: Thought;
  inbox: LifeInbox;
  onClose: () => void;
  onOpen: (t: Thought) => void;
}) {
  const [content, setContent] = useState(thought.content);
  const [newTopic, setNewTopic] = useState("");
  const [newCat, setNewCat] = useState<string | null>(null);
  const cat = inbox.categories.find((c) => c.id === thought.category_id);
  const rel = useMemo(() => related(thought, inbox.thoughts), [thought, inbox.thoughts]);
  const catById = new Map(inbox.categories.map((c) => [c.id, c]));
  const update = (patch: Partial<Thought>) => inbox.updateThought(thought.id, patch);

  return (
    <>
      <motion.div
        className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.aside
        className="fixed bottom-0 right-0 top-0 z-50 flex w-full max-w-md flex-col border-l border-hairline bg-surface/95 backdrop-blur-xl"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", damping: 32, stiffness: 320 }}
        role="dialog"
        aria-label="Detalle del pensamiento"
      >
        <div
          className="h-1 w-full"
          style={{ background: `linear-gradient(90deg, ${cat?.color ?? "#888"}, transparent)` }}
        />
        <div className="flex items-center justify-between px-6 pb-2 pt-5">
          <p className="text-xs text-ink-3">
            {formatDate(thought.created_at)} · {timeAgo(thought.created_at)}
          </p>
          <button onClick={onClose} className="rounded-full p-1.5 text-ink-2 hover:bg-white/5 hover:text-ink" aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className="scroll-thin flex-1 space-y-6 overflow-y-auto px-6 pb-8">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onBlur={() => content.trim() && content !== thought.content && update({ content: content.trim() })}
            rows={Math.min(8, Math.max(2, Math.ceil(content.length / 38)))}
            maxLength={5000}
            className="w-full resize-none bg-transparent text-xl leading-relaxed text-ink outline-none"
          />

          {cat && ACTIONABLE.has(cat.key) && (
            <button
              onClick={() => update({ done: !thought.done })}
              className={`flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition ${thought.done ? "border-[#0aac23]/60 bg-[#0aac23]/15 text-ink" : "border-hairline text-ink-2 hover:text-ink"}`}
            >
              <Check size={15} /> {thought.done ? "Completado" : "Marcar como completado"}
            </button>
          )}

          <Field label="Categoría">
            <div className="flex flex-wrap gap-1.5">
              {inbox.categories.map((c) => (
                <button
                  key={c.id}
                  onClick={() => update({ category_id: c.id })}
                  className="flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition"
                  style={{
                    borderColor: c.id === thought.category_id ? c.color : "var(--hairline)",
                    background: c.id === thought.category_id ? `${c.color}26` : "transparent",
                    color: c.id === thought.category_id ? "var(--ink)" : "var(--ink-2)",
                  }}
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: c.color }} />
                  {c.name}
                </button>
              ))}
              {newCat == null ? (
                <button
                  onClick={() => setNewCat("")}
                  className="flex items-center gap-1 rounded-full border border-dashed border-hairline px-3 py-1 text-xs text-ink-3 hover:text-ink"
                >
                  <Plus size={12} /> Nueva
                </button>
              ) : (
                <input
                  autoFocus
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && newCat.trim()) {
                      const c = inbox.createCategory(newCat);
                      update({ category_id: c.id });
                      setNewCat(null);
                    }
                    if (e.key === "Escape") setNewCat(null);
                  }}
                  onBlur={() => setNewCat(null)}
                  placeholder="Nombre…"
                  className="w-28 rounded-full border border-hairline bg-transparent px-3 py-1 text-xs outline-none"
                />
              )}
            </div>
          </Field>

          <Field label="Prioridad">
            <div className="inline-flex rounded-full border border-hairline p-0.5">
              {(["alta", "media", "baja"] as Priority[]).map((p) => (
                <button
                  key={p}
                  onClick={() => update({ priority: p })}
                  className={`rounded-full px-4 py-1 text-xs transition ${thought.priority === p ? "bg-white/10 text-ink" : "text-ink-3 hover:text-ink-2"}`}
                >
                  {PRIORITY_LABEL[p]}
                </button>
              ))}
            </div>
          </Field>

          <Field label="Fecha / recordatorio">
            <div className="flex items-center gap-2">
              <input
                type="datetime-local"
                value={toLocalInput(thought.due_at)}
                onChange={(e) => update({ due_at: e.target.value ? new Date(e.target.value).toISOString() : null })}
                className="rounded-lg border border-hairline bg-transparent px-3 py-1.5 text-sm text-ink outline-none [color-scheme:dark]"
              />
              {thought.due_at && (
                <button onClick={() => update({ due_at: null })} className="text-xs text-ink-3 hover:text-ink">
                  Quitar
                </button>
              )}
            </div>
          </Field>

          <Field label="Temas">
            <div className="flex flex-wrap gap-1.5">
              {thought.topics.map((tp) => (
                <span key={tp} className="group flex items-center gap-1 rounded-full bg-white/[0.06] px-3 py-1 text-xs text-ink-2">
                  {tp}
                  <button
                    onClick={() => update({ topics: thought.topics.filter((x) => x !== tp) })}
                    className="opacity-40 hover:opacity-100"
                    aria-label={`Quitar ${tp}`}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
              <input
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                onKeyDown={(e) => {
                  const v = newTopic.trim();
                  if (e.key === "Enter" && v && !thought.topics.includes(v)) {
                    update({ topics: [...thought.topics, v] });
                    setNewTopic("");
                  }
                }}
                placeholder="+ tema"
                className="w-20 bg-transparent px-2 py-1 text-xs outline-none placeholder:text-ink-3"
              />
            </div>
          </Field>

          {rel.length > 0 && (
            <Field label="Se conecta con">
              <div className="space-y-1.5">
                {rel.map((r) => {
                  const rc = catById.get(r.category_id);
                  return (
                    <button
                      key={r.id}
                      onClick={() => onOpen(r)}
                      className="flex w-full items-start gap-2.5 rounded-xl border border-hairline px-3 py-2 text-left text-sm text-ink-2 transition hover:border-white/15 hover:text-ink"
                    >
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: rc?.color }} />
                      <span className="line-clamp-2">{r.content}</span>
                    </button>
                  );
                })}
              </div>
            </Field>
          )}
        </div>

        <div className="border-t border-hairline px-6 py-4">
          <button
            onClick={() => {
              inbox.deleteThought(thought.id);
              onClose();
            }}
            className="flex items-center gap-2 text-sm text-ink-3 transition hover:text-[#eb6263]"
          >
            <Trash2 size={15} /> Soltar para siempre
          </button>
        </div>
      </motion.aside>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-[11px] uppercase tracking-wider text-ink-3">{label}</p>
      {children}
    </div>
  );
}
