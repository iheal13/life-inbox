"use client";

import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type Simulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from "d3-force";
import { AnimatePresence, motion } from "motion/react";
import { Crosshair, Pause, Play, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { normalize } from "@/lib/classifier";
import { buildEdges } from "@/lib/connections";
import { hexToRgba } from "@/lib/palette";
import type { LifeInbox } from "@/lib/useLifeInbox";
import type { Category, Thought } from "@/lib/types";
import { formatDate } from "./format";

interface Node extends SimulationNodeDatum {
  id: string;
  kind: "hub" | "thought";
  r: number;
  color: string;
  label: string;
  phase: number;
  thought?: Thought;
  category: Category;
  count?: number;
}
interface Link extends SimulationLinkDatum<Node> {
  kind: "hub" | "sim";
  weight: number;
}

const R = { alta: 7.5, media: 5.8, baja: 4.6 } as const;

export default function MindSpace({ inbox, onOpen }: { inbox: LifeInbox; onOpen: (t: Thought) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const simRef = useRef<Simulation<Node, Link> | null>(null);
  const nodesRef = useRef<Node[]>([]);
  const linksRef = useRef<Link[]>([]);
  const view = useRef({ k: 1, x: 0, y: 0 });
  const hoverRef = useRef<Node | null>(null);
  const focusRef = useRef<string | null>(null);
  const queryRef = useRef("");
  const [hover, setHover] = useState<{ node: Node; sx: number; sy: number } | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [focus, setFocus] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [playing, setPlaying] = useState(false);
  const [showCats, setShowCats] = useState(false); // mobile only; always visible from sm up

  const sorted = useMemo(
    () => [...inbox.thoughts].sort((a, b) => a.created_at.localeCompare(b.created_at)),
    [inbox.thoughts],
  );
  const [cutoff, setCutoff] = useState<number | null>(null); // index into sorted; null = all
  const visibleThoughts = useMemo(() => {
    const upto = cutoff == null ? sorted : sorted.slice(0, cutoff + 1);
    return upto.filter((t) => !hidden.has(t.category_id));
  }, [sorted, cutoff, hidden]);

  const catById = useMemo(() => new Map(inbox.categories.map((c) => [c.id, c])), [inbox.categories]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    inbox.thoughts.forEach((t) => m.set(t.category_id, (m.get(t.category_id) ?? 0) + 1));
    return m;
  }, [inbox.thoughts]);

  useEffect(() => {
    focusRef.current = focus;
  }, [focus]);
  useEffect(() => {
    queryRef.current = normalize(query.trim());
  }, [query]);

  // Timeline playback: the mind grows thought by thought.
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setCutoff((c) => {
        const next = (c ?? -1) + 1;
        if (next >= sorted.length - 1) {
          setPlaying(false);
          return null;
        }
        return next;
      });
    }, 140);
    return () => clearInterval(id);
  }, [playing, sorted.length]);

  // Build / rebuild the graph, keeping positions of nodes that already exist.
  useEffect(() => {
    const prev = new Map(nodesRef.current.map((n) => [n.id, n]));
    const hubs: Node[] = [];
    const cats = new Map<string, number>();
    visibleThoughts.forEach((t) => cats.set(t.category_id, (cats.get(t.category_id) ?? 0) + 1));
    let i = 0;
    cats.forEach((count, catId) => {
      const cat = catById.get(catId);
      if (!cat) return;
      const id = "cat:" + catId;
      const old = prev.get(id);
      const angle = (i++ / Math.max(1, cats.size)) * Math.PI * 2;
      hubs.push({
        id,
        kind: "hub",
        r: 13 + Math.sqrt(count) * 2.6,
        color: cat.color,
        label: cat.name,
        phase: i * 1.7,
        category: cat,
        count,
        x: old?.x ?? Math.cos(angle) * 220,
        y: old?.y ?? Math.sin(angle) * 160,
        vx: old?.vx,
        vy: old?.vy,
      });
    });
    const hubById = new Map(hubs.map((h) => [h.id, h]));
    const tnodes: Node[] = visibleThoughts
      .filter((t) => hubById.has("cat:" + t.category_id))
      .map((t, j) => {
        const old = prev.get(t.id);
        const hub = hubById.get("cat:" + t.category_id)!;
        return {
          id: t.id,
          kind: "thought",
          r: R[t.priority],
          color: hub.color,
          label: t.content,
          phase: j * 0.77,
          thought: t,
          category: hub.category,
          x: old?.x ?? (hub.x ?? 0) + (Math.random() - 0.5) * 40,
          y: old?.y ?? (hub.y ?? 0) + (Math.random() - 0.5) * 40,
          vx: old?.vx,
          vy: old?.vy,
        };
      });
    const nodes = [...hubs, ...tnodes];
    const links: Link[] = [
      ...tnodes.map((n) => ({ source: n.id, target: "cat:" + n.category.id, kind: "hub" as const, weight: 1 })),
      ...buildEdges(visibleThoughts.filter((t) => hubById.has("cat:" + t.category_id))).map((e) => ({
        source: e.source,
        target: e.target,
        kind: "sim" as const,
        weight: e.weight,
      })),
    ];
    nodesRef.current = nodes;
    linksRef.current = links;

    simRef.current?.stop();
    const sim = forceSimulation<Node, Link>(nodes)
      .force(
        "link",
        forceLink<Node, Link>(links)
          .id((d) => d.id)
          .distance((l) => (l.kind === "hub" ? 46 + (l.target as Node).r * 1.6 : 110))
          .strength((l) => (l.kind === "hub" ? 0.4 : Math.min(0.08, 0.025 * l.weight))),
      )
      .force("charge", forceManyBody<Node>().strength((d) => (d.kind === "hub" ? -520 : -26)))
      .force("collide", forceCollide<Node>((d) => d.r + (d.kind === "hub" ? 16 : 3)))
      .force("x", forceX(0).strength(0.04))
      .force("y", forceY(0).strength(0.055))
      .force("breathe", (alpha) => {
        const t = performance.now() / 1000;
        for (const n of nodes) {
          n.vx = (n.vx ?? 0) + Math.sin(t * 0.6 + n.phase) * 0.012 * (1 + alpha);
          n.vy = (n.vy ?? 0) + Math.cos(t * 0.5 + n.phase) * 0.012 * (1 + alpha);
        }
      })
      .alpha(prev.size ? 0.35 : 1)
      .alphaTarget(0.015)
      .velocityDecay(0.35);
    simRef.current = sim;
    return () => {
      sim.stop();
    };
  }, [visibleThoughts, catById]);

  // Render loop
  useEffect(() => {
    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    const ctx = canvas.getContext("2d")!;
    let raf = 0;
    const fam = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
    let w = 0;
    let h = 0;
    const resize = () => {
      const r = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width;
      h = r.height;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const draw = () => {
      const t = performance.now() / 1000;
      const { k, x: vx, y: vy } = view.current;
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2 + vx, h / 2 + vy);
      ctx.scale(k, k);

      const hov = hoverRef.current;
      const foc = focusRef.current;
      const q = queryRef.current;
      const neighbors = new Set<string>();
      if (hov) {
        neighbors.add(hov.id);
        for (const l of linksRef.current) {
          const s = l.source as Node;
          const tg = l.target as Node;
          if (s.id === hov.id) neighbors.add(tg.id);
          if (tg.id === hov.id) neighbors.add(s.id);
        }
      }
      const dim = (n: Node) => {
        if (q && n.kind === "thought" && !normalize(n.label).includes(q)) return true;
        if (foc && n.category.id !== foc) return true;
        if (hov && !neighbors.has(n.id)) return true;
        return false;
      };

      // links
      ctx.lineCap = "round";
      for (const l of linksRef.current) {
        const s = l.source as Node;
        const tg = l.target as Node;
        if (s.x == null || tg.x == null) continue;
        const lit = hov && (s.id === hov.id || tg.id === hov.id);
        const faded = dim(s) && dim(tg);
        if (l.kind === "hub") {
          ctx.strokeStyle = hexToRgba(s.color, lit ? 0.55 : faded ? 0.03 : 0.11);
          ctx.lineWidth = lit ? 1.4 : 0.8;
        } else {
          const g = ctx.createLinearGradient(s.x, s.y!, tg.x, tg.y!);
          const a = lit ? 0.85 : faded ? 0.04 : 0.1 + Math.min(0.2, l.weight * 0.06);
          g.addColorStop(0, hexToRgba(s.color, a));
          g.addColorStop(1, hexToRgba(tg.color, a));
          ctx.strokeStyle = g;
          ctx.lineWidth = lit ? 1.6 : 1;
        }
        ctx.beginPath();
        ctx.moveTo(s.x, s.y!);
        ctx.lineTo(tg.x, tg.y!);
        ctx.stroke();
      }

      // nodes
      for (const n of nodesRef.current) {
        if (n.x == null) continue;
        const faded = dim(n);
        const twinkle = 0.8 + Math.sin(t * 1.4 + n.phase) * 0.2;
        const alpha = faded ? 0.15 : 1;
        const done = n.thought?.done;
        const glowR = n.r * (n.kind === "hub" ? 3.2 : 3.6) * (n === hov ? 1.5 : 1);
        const g = ctx.createRadialGradient(n.x, n.y!, 0, n.x, n.y!, glowR);
        g.addColorStop(0, hexToRgba(n.color, (n.kind === "hub" ? 0.45 : 0.38) * alpha * twinkle * (done ? 0.4 : 1)));
        g.addColorStop(1, hexToRgba(n.color, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(n.x, n.y!, glowR, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(n.x, n.y!, n.r, 0, Math.PI * 2);
        if (n.kind === "hub") {
          const core = ctx.createRadialGradient(n.x - n.r * 0.3, n.y! - n.r * 0.3, 0, n.x, n.y!, n.r);
          core.addColorStop(0, `rgba(255,255,255,${0.9 * alpha})`);
          core.addColorStop(0.35, hexToRgba(n.color, alpha));
          core.addColorStop(1, hexToRgba(n.color, 0.75 * alpha));
          ctx.fillStyle = core;
          ctx.fill();
        } else if (done) {
          ctx.strokeStyle = hexToRgba(n.color, 0.8 * alpha);
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else {
          ctx.fillStyle = hexToRgba(n.color, alpha);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(n.x - n.r * 0.25, n.y! - n.r * 0.25, n.r * 0.35, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255,255,255,${0.55 * alpha})`;
          ctx.fill();
        }
        if (n === hov && n.kind === "thought") {
          ctx.beginPath();
          ctx.arc(n.x, n.y!, n.r + 4, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(255,255,255,.8)";
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }

      // labels (screen-size text)
      ctx.textAlign = "center";
      for (const n of nodesRef.current) {
        if (n.x == null) continue;
        const faded = dim(n);
        if (n.kind === "hub") {
          ctx.font = `600 ${13 / k}px ${fam}`;
          ctx.fillStyle = `rgba(237,237,242,${faded ? 0.25 : 0.95})`;
          ctx.fillText(n.label, n.x, n.y! + n.r + 18 / k);
          ctx.font = `${11 / k}px ${fam}`;
          ctx.fillStyle = `rgba(154,154,174,${faded ? 0.2 : 0.85})`;
          ctx.fillText(String(n.count), n.x, n.y! + n.r + 32 / k);
        } else if (k > 1.7 && !faded) {
          ctx.font = `${11 / k}px ${fam}`;
          ctx.fillStyle = "rgba(237,237,242,.7)";
          const s = n.label.length > 32 ? n.label.slice(0, 30) + "…" : n.label;
          ctx.fillText(s, n.x, n.y! - n.r - 6 / k);
        }
      }
      ctx.restore();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  const onOpenRef = useRef(onOpen);
  useEffect(() => {
    onOpenRef.current = onOpen;
  }, [onOpen]);

  // Pointer interaction: hover, drag nodes, pan, zoom, click.
  useEffect(() => {
    const canvas = canvasRef.current!;
    const toWorld = (cx: number, cy: number) => {
      const r = canvas.getBoundingClientRect();
      const { k, x, y } = view.current;
      return { x: (cx - r.left - r.width / 2 - x) / k, y: (cy - r.top - r.height / 2 - y) / k, r };
    };
    const pick = (cx: number, cy: number) => {
      const p = toWorld(cx, cy);
      let best: Node | null = null;
      let bd = Infinity;
      for (const n of nodesRef.current) {
        const d = Math.hypot((n.x ?? 0) - p.x, (n.y ?? 0) - p.y);
        const hit = n.r + 6 / view.current.k;
        if (d < hit && d < bd) {
          best = n;
          bd = d;
        }
      }
      return best;
    };

    let drag: { node: Node | null; sx: number; sy: number; vx: number; vy: number; moved: boolean } | null = null;

    const onDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      const node = pick(e.clientX, e.clientY);
      drag = { node, sx: e.clientX, sy: e.clientY, vx: view.current.x, vy: view.current.y, moved: false };
      if (node) {
        node.fx = node.x;
        node.fy = node.y;
        simRef.current?.alphaTarget(0.2).restart();
      }
    };
    const onMove = (e: PointerEvent) => {
      if (drag) {
        if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 4) drag.moved = true;
        if (drag.node) {
          const p = toWorld(e.clientX, e.clientY);
          drag.node.fx = p.x;
          drag.node.fy = p.y;
        } else {
          view.current.x = drag.vx + (e.clientX - drag.sx);
          view.current.y = drag.vy + (e.clientY - drag.sy);
        }
      }
      const n = drag?.node ?? pick(e.clientX, e.clientY);
      hoverRef.current = n;
      canvas.style.cursor = n ? "pointer" : drag ? "grabbing" : "grab";
      if (n && n.x != null) {
        const r = canvas.getBoundingClientRect();
        const { k, x, y } = view.current;
        setHover({ node: n, sx: r.width / 2 + x + n.x * k, sy: r.height / 2 + y + n.y! * k });
      } else setHover(null);
    };
    const onUp = () => {
      if (!drag) return;
      const { node, moved } = drag;
      if (node) {
        node.fx = null;
        node.fy = null;
        simRef.current?.alphaTarget(0.015);
        if (!moved) {
          if (node.kind === "thought" && node.thought) onOpenRef.current(node.thought);
          else setFocus((f) => (f === node.category.id ? null : node.category.id));
        }
      } else if (!moved) setFocus(null);
      drag = null;
    };
    const onLeave = () => {
      if (!drag) {
        hoverRef.current = null;
        setHover(null);
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      const v = view.current;
      const k2 = Math.min(5, Math.max(0.25, v.k * Math.exp(-e.deltaY * 0.0015)));
      const mx = e.clientX - r.left - r.width / 2;
      const my = e.clientY - r.top - r.height / 2;
      v.x = mx - ((mx - v.x) * k2) / v.k;
      v.y = my - ((my - v.y) * k2) / v.k;
      v.k = k2;
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, []);

  const usedCats = inbox.categories.filter((c) => counts.get(c.id));
  const cutoffDate = cutoff != null && sorted[cutoff] ? formatDate(sorted[cutoff].created_at) : null;

  return (
    <div ref={wrapRef} className="relative h-full w-full overflow-hidden">
      <canvas ref={canvasRef} className="absolute inset-0 touch-none" style={{ cursor: "grab" }} />

      {inbox.thoughts.length === 0 && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-lg text-ink-2">Tu universo mental está vacío.</p>
            <p className="mt-1 text-sm text-ink-3">Cada pensamiento que sueltes se convertirá en una estrella.</p>
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="absolute left-4 top-4 flex flex-col gap-3 sm:left-6">
        <div className="glass flex w-64 items-center gap-2 rounded-full px-3.5 py-2">
          <Search size={15} className="text-ink-3" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar en tu mente…"
            className="w-full bg-transparent text-sm outline-none placeholder:text-ink-3"
          />
        </div>
        <button
          onClick={() => setShowCats((v) => !v)}
          className="glass w-max rounded-full px-3.5 py-1.5 text-xs text-ink-2 sm:hidden"
        >
          {showCats ? "Ocultar categorías" : "Categorías"}
        </button>
        <div className={`glass scroll-thin ${showCats ? "flex" : "hidden"} max-h-[50vh] w-64 flex-col gap-0.5 overflow-auto rounded-2xl p-2 sm:flex`}>
          <p className="px-2 pb-1 pt-0.5 text-[11px] uppercase tracking-wider text-ink-3">Categorías</p>
          {usedCats.map((c) => {
            const off = hidden.has(c.id);
            return (
              <button
                key={c.id}
                onClick={() =>
                  setHidden((h) => {
                    const n = new Set(h);
                    if (n.has(c.id)) n.delete(c.id);
                    else n.add(c.id);
                    return n;
                  })
                }
                onDoubleClick={() => setFocus((f) => (f === c.id ? null : c.id))}
                className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition hover:bg-white/[0.05] ${off ? "opacity-40" : ""} ${focus === c.id ? "bg-white/[0.07]" : ""}`}
                title="Clic: mostrar/ocultar · Doble clic: enfocar"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: off ? "transparent" : c.color, border: `1.5px solid ${c.color}`, boxShadow: off ? "none" : `0 0 8px ${c.color}` }}
                />
                <span className="flex-1 text-ink">{c.name}</span>
                <span className="text-xs tabular-nums text-ink-3">{counts.get(c.id)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="absolute right-4 top-4 sm:right-6">
        <button
          onClick={() => {
            view.current = { k: 1, x: 0, y: 0 };
            setFocus(null);
          }}
          className="glass grid h-10 w-10 place-items-center rounded-full text-ink-2 hover:text-ink"
          aria-label="Centrar vista"
          title="Centrar vista"
        >
          <Crosshair size={17} />
        </button>
      </div>

      {/* Timeline */}
      {sorted.length > 1 && (
        <div className="glass absolute bottom-5 left-1/2 flex w-[min(640px,calc(100%-2rem))] -translate-x-1/2 items-center gap-3 rounded-full px-4 py-2.5">
          <button
            onClick={() => {
              if (!playing && cutoff == null) setCutoff(0);
              setPlaying((p) => !p);
            }}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/[0.08] text-ink hover:bg-white/[0.14]"
            aria-label={playing ? "Pausar" : "Reproducir la evolución de tu mente"}
          >
            {playing ? <Pause size={14} /> : <Play size={14} className="translate-x-px" />}
          </button>
          <input
            type="range"
            min={0}
            max={sorted.length - 1}
            value={cutoff ?? sorted.length - 1}
            onChange={(e) => {
              const v = Number(e.target.value);
              setPlaying(false);
              setCutoff(v >= sorted.length - 1 ? null : v);
            }}
            className="flex-1 accent-[#a8b4ff]"
            aria-label="Viajar en el tiempo"
          />
          <span className="w-36 shrink-0 text-right text-xs tabular-nums text-ink-2">{cutoffDate ?? "Hoy · toda tu mente"}</span>
        </div>
      )}

      {/* Tooltip */}
      <AnimatePresence>
        {hover && (
          <motion.div
            key={hover.node.id}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="glass pointer-events-none absolute z-20 max-w-xs rounded-xl px-3 py-2 text-sm shadow-2xl"
            style={{ left: hover.sx + 14, top: hover.sy + 14 }}
          >
            <div className="mb-0.5 flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-ink-2">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: hover.node.color }} />
              {hover.node.category.name}
              {hover.node.kind === "hub" && ` · ${hover.node.count} pensamientos`}
            </div>
            {hover.node.thought && (
              <>
                <p className="text-ink">{hover.node.thought.content}</p>
                <p className="mt-1 text-[11px] text-ink-3">
                  {formatDate(hover.node.thought.created_at)} · {hover.node.thought.topics.join(", ")}
                </p>
              </>
            )}
            {hover.node.kind === "hub" && <p className="text-xs text-ink-3">Clic para enfocar</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
