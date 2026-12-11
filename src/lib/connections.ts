import { normalize } from "./classifier";
import type { Thought } from "./types";

const STOP = new Set(
  "a al algo ante antes como con contra cual cuando de del desde donde el ella ellos en entre era es esa ese eso esta este esto estos fue ha hay la las le les lo los mas me mi mis mucho muy nada ni no nos o para pero poco por porque que se ser si sin sobre su sus tambien te tengo tiene todo tu un una uno unos y ya yo hoy manana tener hacer quiero the and for with this that".split(" "),
);

export function keywords(text: string): Set<string> {
  return new Set(
    normalize(text)
      .replace(/[^a-z0-9ñ\s]/g, " ")
      .split(/\s+/)
      .filter((x) => x.length > 3 && !STOP.has(x))
      .map((x) => x.replace(/(es|s)$/, "")),
  );
}

export interface Edge {
  source: string;
  target: string;
  weight: number;
}

/** Similarity edges between thoughts: shared topics, same category, shared keywords. */
export function buildEdges(thoughts: Thought[], maxPerNode = 3, threshold = 1.1): Edge[] {
  const kw = new Map(thoughts.map((t) => [t.id, keywords(t.content)]));
  const candidates = new Map<string, Edge[]>();
  for (let i = 0; i < thoughts.length; i++) {
    for (let j = i + 1; j < thoughts.length; j++) {
      const a = thoughts[i];
      const b = thoughts[j];
      const sharedTopics = a.topics.filter((x) => x !== "Personal" && b.topics.includes(x)).length;
      const ka = kw.get(a.id)!;
      const kb = kw.get(b.id)!;
      let inter = 0;
      ka.forEach((x) => kb.has(x) && inter++);
      const union = ka.size + kb.size - inter || 1;
      const score = sharedTopics * 0.9 + (a.category_id === b.category_id ? 0.4 : 0) + (inter / union) * 4;
      if (score < threshold) continue;
      const e = { source: a.id, target: b.id, weight: score };
      (candidates.get(a.id) ?? candidates.set(a.id, []).get(a.id)!).push(e);
      (candidates.get(b.id) ?? candidates.set(b.id, []).get(b.id)!).push(e);
    }
  }
  const keep = new Set<Edge>();
  candidates.forEach((list) => {
    list.sort((x, y) => y.weight - x.weight).slice(0, maxPerNode).forEach((e) => keep.add(e));
  });
  return [...keep];
}

export function related(thought: Thought, all: Thought[], n = 5): Thought[] {
  const edges = buildEdges(all, 6, 0.9).filter((e) => e.source === thought.id || e.target === thought.id);
  edges.sort((a, b) => b.weight - a.weight);
  const byId = new Map(all.map((t) => [t.id, t]));
  return edges.slice(0, n).map((e) => byId.get(e.source === thought.id ? e.target : e.source)!).filter(Boolean);
}
