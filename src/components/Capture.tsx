"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, Sparkles } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { hexToRgba } from "@/lib/palette";
import type { Captured, LifeInbox } from "@/lib/useLifeInbox";
import type { Category, Thought } from "@/lib/types";
import { formatDue, PRIORITY_LABEL } from "./format";

const PLACEHOLDERS = [
  "¿Qué tienes en mente?",
  "Una idea de negocio…",
  "Tengo que llamar a mamá mañana…",
  "Aprendí que…",
  "Le prometí a Carla…",
  "Algo que no quieres olvidar…",
];

const SUGGESTIONS = [
  "Idea: una app para intercambiar libros en mi colonia",
  "Tengo que pagar la renta el viernes",
  "Aprendí que caminar me ayuda a pensar mejor",
];

interface Burst {
  id: string;
  color: string;
  particles: { dx: number; dy: number; size: number; white: boolean; delay: number }[];
}

interface Size {
  w: number;
  h: number;
  cx: number;
  cy: number;
}

const MAX_BUBBLES = 10;

// Hand-placed orbit slots (fractions of the canvas) that stay clear of the center column.
// Order alternates sides so consecutive captures land far from each other.
const SLOTS: [number, number][] = [
  [0.33, 0.13], [0.86, 0.5], [0.33, 0.87], [0.13, 0.28], [0.67, 0.13],
  [0.67, 0.87], [0.13, 0.72], [0.86, 0.26], [0.13, 0.5], [0.86, 0.74],
];
const SLOTS_NARROW: [number, number][] = [[0.27, 0.11], [0.73, 0.89], [0.73, 0.11], [0.27, 0.89]];

function slotPosition(i: number, s: Size) {
  const list = s.w < 900 ? SLOTS_NARROW : SLOTS;
  const [fx, fy] = list[i % list.length];
  return { x: s.w * fx, y: s.h * fy };
}

export default function Capture({
  inbox,
  onOpen,
}: {
  inbox: LifeInbox;
  onOpen: (t: Thought) => void;
}) {
  const [text, setText] = useState("");
  const [ph, setPh] = useState(0);
  const [bursts, setBursts] = useState<Burst[]>([]);
  const [last, setLast] = useState<Captured | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [size, setSize] = useState<Size | null>(null);
  const [pulse, setPulse] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  const catById = useMemo(() => new Map(inbox.categories.map((c) => [c.id, c])), [inbox.categories]);

  useEffect(() => {
    const id = setInterval(() => setPh((p) => (p + 1) % PLACEHOLDERS.length), 3600);
    return () => clearInterval(id);
  }, []);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const c = cardRef.current?.getBoundingClientRect();
      setSize({
        w: r.width,
        h: r.height,
        cx: c ? c.left - r.left + c.width / 2 : r.width / 2,
        cy: c ? c.top - r.top + c.height / 2 : r.height / 2,
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    taRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!last) return;
    const id = setTimeout(() => setLast(null), 7000);
    return () => clearTimeout(id);
  }, [last]);

  // Each thought keeps a stable orbit slot (its index mod N) so the newest replaces the oldest.
  const orbit = useMemo(() => {
    const sorted = [...inbox.thoughts].sort((a, b) => a.created_at.localeCompare(b.created_at));
    const n = size && size.w < 900 ? SLOTS_NARROW.length : MAX_BUBBLES;
    const startIdx = Math.max(0, sorted.length - n);
    return sorted.slice(startIdx).map((t, k) => ({ t, slot: (startIdx + k) % n }));
  }, [inbox.thoughts, size]);

  function submit(value = text) {
    const content = value.trim();
    if (!content) return;
    const res = inbox.capture(content);
    const color = res.category.color;
    const particles = Array.from({ length: 22 }, () => {
      const a = Math.random() * Math.PI * 2;
      const d = 90 + Math.random() * 200;
      return {
        dx: Math.cos(a) * d * 1.6,
        dy: Math.sin(a) * d,
        size: 2 + Math.random() * 4,
        white: Math.random() < 0.35,
        delay: Math.random() * 0.12,
      };
    });
    const burst = { id: res.thought.id, color, particles };
    setBursts((b) => [...b, burst]);
    setTimeout(() => setBursts((b) => b.filter((x) => x.id !== burst.id)), 1600);
    setFresh((f) => new Set(f).add(res.thought.id));
    setPulse(color);
    setTimeout(() => setPulse(null), 900);
    setLast(res);
    setText("");
    taRef.current?.focus();
  }

  const empty = inbox.thoughts.length === 0;

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden">
      {/* Orbiting recent thoughts */}
      {size && (
        <AnimatePresence>
          {orbit.map(({ t, slot }) => {
            const cat = catById.get(t.category_id);
            if (!cat) return null;
            const pos = slotPosition(slot, size);
            return (
              <OrbitBubble
                key={t.id}
                thought={t}
                category={cat}
                x={pos.x}
                y={pos.y}
                from={fresh.has(t.id) ? { x: size.cx - pos.x, y: size.cy - pos.y } : null}
                seed={slot}
                onClick={() => onOpen(t)}
              />
            );
          })}
        </AnimatePresence>
      )}

      {/* Light bursts */}
      {size &&
        bursts.map((b) => (
          <div key={b.id} className="pointer-events-none absolute" style={{ left: size.cx, top: size.cy }}>
            {[0, 0.15].map((delay, i) => (
              <motion.div
                key={i}
                className="absolute rounded-[32px]"
                style={{
                  width: Math.min(size.w - 32, 680),
                  height: 120,
                  x: "-50%",
                  y: "-50%",
                  border: `${i ? 1 : 2}px solid ${b.color}`,
                  boxShadow: `0 0 40px ${hexToRgba(b.color, 0.6)}, inset 0 0 30px ${hexToRgba(b.color, 0.3)}`,
                }}
                initial={{ scale: 1, opacity: 0.9 }}
                animate={{ scale: i ? 2.2 : 1.6, opacity: 0 }}
                transition={{ duration: 1.1, delay, ease: [0.16, 1, 0.3, 1] }}
              />
            ))}
            <motion.div
              className="absolute rounded-full"
              style={{
                width: 320,
                height: 320,
                x: "-50%",
                y: "-50%",
                background: `radial-gradient(circle, ${hexToRgba(b.color, 0.55)}, transparent 65%)`,
              }}
              initial={{ scale: 0.2, opacity: 1 }}
              animate={{ scale: 2.4, opacity: 0 }}
              transition={{ duration: 1.2, ease: "easeOut" }}
            />
            {b.particles.map((p, i) => (
              <motion.span
                key={i}
                className="absolute rounded-full"
                style={{
                  width: p.size,
                  height: p.size,
                  background: p.white ? "#fff" : b.color,
                  boxShadow: `0 0 ${p.size * 3}px ${p.white ? "#fff" : b.color}`,
                }}
                initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                animate={{ x: p.dx, y: p.dy, opacity: 0, scale: 0.3 }}
                transition={{ duration: 1.1 + p.delay * 3, delay: p.delay, ease: [0.2, 0.8, 0.3, 1] }}
              />
            ))}
          </div>
        ))}

      {/* Center column */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: empty ? 1 : 0.85, y: 0 }}
          transition={{ duration: 0.8 }}
          className="mb-7 text-center"
        >
          <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">
            <span className="bg-gradient-to-b from-white to-white/70 bg-clip-text text-transparent">Empty your mind.</span>{" "}
            <span className="bg-gradient-to-r from-[#9887ef] via-[#a8b4ff] to-[#00a888] bg-clip-text text-transparent">
              Find clarity.
            </span>
          </h1>
          {empty && (
            <p className="mt-3 text-sm text-ink-2 sm:text-base">
              Escribe lo que sea. Primero captura, el orden viene después.
            </p>
          )}
        </motion.div>

        <motion.div
          ref={cardRef}
          className="glass pointer-events-auto relative w-full max-w-[680px] rounded-[32px] p-2 pl-6"
          animate={{
            boxShadow: pulse
              ? `0 0 0 1px ${hexToRgba(pulse, 0.8)}, 0 0 60px ${hexToRgba(pulse, 0.45)}, 0 20px 80px rgba(0,0,0,.5)`
              : "0 0 0 1px rgba(255,255,255,0.04), 0 0 50px rgba(152,135,239,0.10), 0 20px 80px rgba(0,0,0,.5)",
            scale: pulse ? [1, 0.985, 1] : 1,
          }}
          transition={{ duration: 0.5 }}
        >
          <div className="flex items-end gap-3">
            <div className="relative flex-1 py-3">
              <textarea
                ref={taRef}
                value={text}
                rows={1}
                onChange={(e) => {
                  setText(e.target.value);
                  e.target.style.height = "auto";
                  e.target.style.height = Math.min(e.target.scrollHeight, 168) + "px";
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    submit();
                    e.currentTarget.style.height = "auto";
                  }
                }}
                maxLength={5000}
                aria-label="Captura un pensamiento"
                className="scroll-thin block w-full resize-none bg-transparent text-lg leading-7 text-ink outline-none placeholder:text-transparent"
              />
              {!text && (
                <AnimatePresence mode="wait">
                  <motion.span
                    key={ph}
                    className="pointer-events-none absolute left-0 top-3 text-lg leading-7 text-ink-3"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.35 }}
                  >
                    {PLACEHOLDERS[ph]}
                  </motion.span>
                </AnimatePresence>
              )}
            </div>
            <motion.button
              type="button"
              onClick={() => submit()}
              disabled={!text.trim()}
              aria-label="Soltar pensamiento"
              whileTap={{ scale: 0.9 }}
              className="mb-1 grid h-11 w-11 shrink-0 place-items-center rounded-full transition-all disabled:cursor-default"
              style={{
                background: text.trim() ? "linear-gradient(135deg,#a8b4ff,#9887ef)" : "rgba(255,255,255,0.06)",
                color: text.trim() ? "#0b0b12" : "var(--ink-3)",
                boxShadow: text.trim() ? "0 0 24px rgba(168,180,255,.55)" : "none",
              }}
            >
              <ArrowUp size={20} strokeWidth={2.4} />
            </motion.button>
          </div>
        </motion.div>

        <div className="pointer-events-auto mt-4 flex min-h-[64px] flex-col items-center gap-3">
          <AnimatePresence mode="wait">
            {last ? (
              <ResultChip key={last.thought.id} res={last} onAdjust={() => onOpen(last.thought)} />
            ) : empty ? (
              <motion.div
                key="sugg"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-wrap justify-center gap-2"
              >
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => submit(s)}
                    className="rounded-full border border-hairline bg-white/[0.03] px-3.5 py-1.5 text-xs text-ink-2 transition hover:border-white/20 hover:text-ink"
                  >
                    {s}
                  </button>
                ))}
                <button
                  onClick={() => inbox.loadExample()}
                  className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs text-[#a8b4ff] transition hover:bg-white/[0.04]"
                >
                  <Sparkles size={13} /> Cargar mente de ejemplo
                </button>
              </motion.div>
            ) : (
              <motion.p
                key="hint"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="text-xs text-ink-3"
              >
                Enter para soltar · Shift + Enter nueva línea · {inbox.thoughts.length} pensamientos en tu mente
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function OrbitBubble({
  thought,
  category,
  x,
  y,
  from,
  seed,
  onClick,
}: {
  thought: Thought;
  category: Category;
  x: number;
  y: number;
  from: { x: number; y: number } | null;
  seed: number;
  onClick: () => void;
}) {
  const c = category.color;
  const label = thought.content.length > 46 ? thought.content.slice(0, 44).trimEnd() + "…" : thought.content;
  return (
    <motion.div
      className="absolute z-10"
      style={{ left: x, top: y }}
      initial={
        from
          ? { x: from.x, y: from.y, scale: 1.25, opacity: 1 }
          : { x: 0, y: 12, scale: 0.9, opacity: 0 }
      }
      animate={{ x: 0, y: 0, scale: 1, opacity: 1 }}
      exit={{ opacity: 0, scale: 0.6, filter: "blur(6px)", transition: { duration: 0.6 } }}
      transition={
        from
          ? { duration: 1.25, ease: [0.22, 1, 0.36, 1] }
          : { duration: 0.8, delay: seed * 0.05, ease: "easeOut" }
      }
    >
      <div className="-translate-x-1/2 -translate-y-1/2">
      <motion.button
        onClick={onClick}
        className="group relative block w-max max-w-[min(220px,42vw)] rounded-2xl rounded-bl-md px-3.5 py-2 text-left text-[13px] leading-snug backdrop-blur-md"
        initial={from ? { backgroundColor: "rgba(255,255,255,0.92)", color: "#0b0b12" } : false}
        animate={{
          backgroundColor: hexToRgba(c, 0.16),
          color: "#ededf2",
          y: [0, -5, 0],
        }}
        transition={{
          backgroundColor: { duration: 1.1, delay: from ? 0.25 : 0 },
          color: { duration: 0.8, delay: from ? 0.35 : 0 },
          y: { duration: 5 + (seed % 4), repeat: Infinity, ease: "easeInOut", delay: seed * 0.3 },
        }}
        whileHover={{ scale: 1.05 }}
        style={{
          border: `1px solid ${hexToRgba(c, 0.5)}`,
          boxShadow: `0 0 24px ${hexToRgba(c, 0.25)}, inset 0 1px 0 rgba(255,255,255,.08)`,
        }}
      >
        <span className="mb-1 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-ink-2">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: c, boxShadow: `0 0 8px ${c}` }} />
          {category.name}
        </span>
        <span className={thought.done ? "text-ink-3 line-through" : ""}>{label}</span>
      </motion.button>
      </div>
    </motion.div>
  );
}

function ResultChip({ res, onAdjust }: { res: Captured; onAdjust: () => void }) {
  const { category, classification } = res;
  const items = [
    classification.topics.join(", "),
    `Prioridad ${PRIORITY_LABEL[classification.priority].toLowerCase()}`,
    classification.due_at ? formatDue(classification.due_at) : null,
  ].filter(Boolean) as string[];
  return (
    <motion.div
      initial={{ opacity: 0, y: -6, filter: "blur(4px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      exit={{ opacity: 0, y: 4 }}
      transition={{ duration: 0.5, delay: 0.35 }}
      className="flex flex-col items-center gap-2"
    >
      <div className="glass flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 rounded-full px-4 py-2 text-xs text-ink-2">
        <span className="flex items-center gap-1.5 font-medium text-ink">
          <span className="h-2 w-2 rounded-full" style={{ background: category.color, boxShadow: `0 0 10px ${category.color}` }} />
          {category.name}
        </span>
        {items.map((it) => (
          <span key={it} className="flex items-center gap-2.5">
            <span className="text-ink-3">·</span>
            {it}
          </span>
        ))}
        <button onClick={onAdjust} className="ml-1 text-[#a8b4ff] hover:underline">
          Ajustar
        </button>
      </div>
      {res.isNewCategory && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="flex items-center gap-1.5 text-[11px] text-ink-3"
        >
          <Sparkles size={12} /> Nueva categoría en tu mente: {category.name}. Puedes cambiar su color en Claridad.
        </motion.p>
      )}
    </motion.div>
  );
}
