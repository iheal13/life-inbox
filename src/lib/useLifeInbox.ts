"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { classify } from "./classifier";
import { pickColor } from "./palette";
import { SEED } from "./seed";
import type { Store } from "./store";
import type { Category, Classification, Thought } from "./types";

export interface Captured {
  thought: Thought;
  category: Category;
  classification: Classification;
  isNewCategory: boolean;
}

export function useLifeInbox(store: Store | null) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [thoughts, setThoughts] = useState<Thought[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const catsRef = useRef<Category[]>([]);
  useEffect(() => {
    catsRef.current = categories;
  }, [categories]);

  useEffect(() => {
    if (!store) return;
    let alive = true;
    store
      .load()
      .then((d) => {
        if (!alive) return;
        catsRef.current = d.categories;
        setCategories(d.categories);
        setThoughts(d.thoughts);
      })
      .catch((e: Error) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [store]);

  const fail = useCallback((e: unknown) => setError(e instanceof Error ? e.message : String(e)), []);

  // All remote writes run strictly in order. Without this, e.g. a thought insert could reach
  // Supabase before the category it references (FK/RLS rejection), or an edit could run
  // before the row exists (silently updating 0 rows). A failed job reports and the queue continues.
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const enqueue = useCallback(
    (job: () => Promise<void>) => {
      queueRef.current = queueRef.current.then(job).catch(fail);
    },
    [fail],
  );

  /** Finds or creates the category for a key (random color for new ones). Mutates the provided list. */
  const ensureCategory = (key: string, name: string, list: Category[], created: Category[]) => {
    let cat = list.find((c) => c.key === key);
    if (cat) return { cat, isNew: false };
    cat = {
      id: crypto.randomUUID(),
      key,
      name,
      color: pickColor(list.map((c) => c.color)),
      created_at: new Date().toISOString(),
    };
    list.push(cat);
    created.push(cat);
    return { cat, isNew: true };
  };

  const capture = useCallback(
    (content: string): Captured => {
      const classification = classify(content);
      const list = [...catsRef.current];
      const created: Category[] = [];
      const { cat, isNew } = ensureCategory(classification.categoryKey, classification.categoryName, list, created);
      const thought: Thought = {
        id: crypto.randomUUID(),
        content: content.trim(),
        category_id: cat.id,
        topics: classification.topics,
        priority: classification.priority,
        due_at: classification.due_at,
        done: false,
        created_at: new Date().toISOString(),
      };
      catsRef.current = list;
      setCategories(list);
      setThoughts((t) => [...t, thought]);
      enqueue(async () => {
        for (const c of created) await store!.upsertCategory(c);
        await store!.addThoughts([thought]);
      });
      return { thought, category: cat, classification, isNewCategory: isNew };
    },
    [store, enqueue],
  );

  const updateThought = useCallback(
    (id: string, patch: Partial<Thought>) => {
      setThoughts((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
      if (store) enqueue(() => store.updateThought(id, patch));
    },
    [store, enqueue],
  );

  const deleteThought = useCallback(
    (id: string) => {
      setThoughts((ts) => ts.filter((t) => t.id !== id));
      if (store) enqueue(() => store.deleteThought(id));
    },
    [store, enqueue],
  );

  const updateCategory = useCallback(
    (id: string, patch: Partial<Category>) => {
      catsRef.current = catsRef.current.map((c) => (c.id === id ? { ...c, ...patch } : c));
      setCategories(catsRef.current);
      if (store) enqueue(() => store.updateCategory(id, patch));
    },
    [store, enqueue],
  );

  const createCategory = useCallback(
    (name: string): Category => {
      const key = name.toLowerCase().trim().replace(/\s+/g, "-") || "categoria";
      const list = [...catsRef.current];
      const created: Category[] = [];
      const { cat } = ensureCategory(key, name.trim(), list, created);
      catsRef.current = list;
      setCategories(list);
      created.forEach((c) => store && enqueue(() => store.upsertCategory(c)));
      return cat;
    },
    [store, enqueue],
  );

  const loadExample = useCallback(async () => {
    const list = [...catsRef.current];
    const created: Category[] = [];
    const now = Date.now();
    const newThoughts: Thought[] = SEED.map(([daysAgo, hour, text, done]) => {
      const at = new Date(now - daysAgo * 864e5);
      at.setHours(hour, Math.floor(Math.random() * 60), 0, 0);
      const c = classify(text, at);
      const { cat } = ensureCategory(c.categoryKey, c.categoryName, list, created);
      return {
        id: crypto.randomUUID(),
        content: text,
        category_id: cat.id,
        topics: c.topics,
        priority: c.priority,
        // Example deadlines that are long past would only clutter "Próximo".
        due_at: c.due_at && new Date(c.due_at).getTime() > now - 2 * 864e5 ? c.due_at : null,
        done: Boolean(done),
        created_at: at.toISOString(),
      };
    });
    catsRef.current = list;
    setCategories(list);
    setThoughts((t) => [...t, ...newThoughts].sort((a, b) => a.created_at.localeCompare(b.created_at)));
    enqueue(async () => {
      for (const c of created) await store!.upsertCategory(c);
      await store!.addThoughts(newThoughts);
    });
  }, [store, enqueue]);

  const clearAll = useCallback(async () => {
    catsRef.current = [];
    setThoughts([]);
    setCategories([]);
    if (store) enqueue(() => store.clearAll());
  }, [store, enqueue]);

  return {
    categories,
    thoughts,
    loading,
    error,
    dismissError: () => setError(null),
    capture,
    updateThought,
    deleteThought,
    updateCategory,
    createCategory,
    loadExample,
    clearAll,
  };
}

export type LifeInbox = ReturnType<typeof useLifeInbox>;
