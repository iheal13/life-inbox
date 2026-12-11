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
      (async () => {
        for (const c of created) await store!.upsertCategory(c);
        await store!.addThoughts([thought]);
      })().catch(fail);
      return { thought, category: cat, classification, isNewCategory: isNew };
    },
    [store, fail],
  );

  const updateThought = useCallback(
    (id: string, patch: Partial<Thought>) => {
      setThoughts((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
      store?.updateThought(id, patch).catch(fail);
    },
    [store, fail],
  );

  const deleteThought = useCallback(
    (id: string) => {
      setThoughts((ts) => ts.filter((t) => t.id !== id));
      store?.deleteThought(id).catch(fail);
    },
    [store, fail],
  );

  const updateCategory = useCallback(
    (id: string, patch: Partial<Category>) => {
      catsRef.current = catsRef.current.map((c) => (c.id === id ? { ...c, ...patch } : c));
      setCategories(catsRef.current);
      store?.updateCategory(id, patch).catch(fail);
    },
    [store, fail],
  );

  const createCategory = useCallback(
    (name: string): Category => {
      const key = name.toLowerCase().trim().replace(/\s+/g, "-") || "categoria";
      const list = [...catsRef.current];
      const created: Category[] = [];
      const { cat } = ensureCategory(key, name.trim(), list, created);
      catsRef.current = list;
      setCategories(list);
      created.forEach((c) => store?.upsertCategory(c).catch(fail));
      return cat;
    },
    [store, fail],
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
    try {
      for (const c of created) await store!.upsertCategory(c);
      await store!.addThoughts(newThoughts);
    } catch (e) {
      fail(e);
    }
  }, [store, fail]);

  const clearAll = useCallback(async () => {
    catsRef.current = [];
    setThoughts([]);
    setCategories([]);
    await store?.clearAll().catch(fail);
  }, [store, fail]);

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
