"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Category, Thought } from "./types";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const supabaseEnabled = Boolean(URL && KEY);

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  if (!supabaseEnabled) throw new Error("Supabase no está configurado");
  client ??= createClient(URL!, KEY!, { auth: { persistSession: true, detectSessionInUrl: true } });
  return client;
}

export interface Data {
  categories: Category[];
  thoughts: Thought[];
}

export interface Store {
  mode: "local" | "supabase";
  load(): Promise<Data>;
  upsertCategory(c: Category): Promise<void>;
  updateCategory(id: string, patch: Partial<Category>): Promise<void>;
  addThoughts(t: Thought[]): Promise<void>;
  updateThought(id: string, patch: Partial<Thought>): Promise<void>;
  deleteThought(id: string): Promise<void>;
  clearAll(): Promise<void>;
}

// ---------- Local (browser) store ----------
const LS_KEY = "life-inbox:v1";

function readLocal(): Data {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return JSON.parse(raw) as Data;
  } catch {}
  return { categories: [], thoughts: [] };
}
function writeLocal(d: Data) {
  localStorage.setItem(LS_KEY, JSON.stringify(d));
}

export const localStore: Store = {
  mode: "local",
  async load() {
    return readLocal();
  },
  async upsertCategory(c) {
    const d = readLocal();
    d.categories = [...d.categories.filter((x) => x.id !== c.id), c];
    writeLocal(d);
  },
  async updateCategory(id, patch) {
    const d = readLocal();
    d.categories = d.categories.map((c) => (c.id === id ? { ...c, ...patch } : c));
    writeLocal(d);
  },
  async addThoughts(ts) {
    const d = readLocal();
    d.thoughts = [...d.thoughts, ...ts];
    writeLocal(d);
  },
  async updateThought(id, patch) {
    const d = readLocal();
    d.thoughts = d.thoughts.map((t) => (t.id === id ? { ...t, ...patch } : t));
    writeLocal(d);
  },
  async deleteThought(id) {
    const d = readLocal();
    d.thoughts = d.thoughts.filter((t) => t.id !== id);
    writeLocal(d);
  },
  async clearAll() {
    writeLocal({ categories: [], thoughts: [] });
  },
};

// ---------- Supabase store ----------
function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

export const supabaseStore: Store = {
  mode: "supabase",
  async load() {
    const sb = supabase();
    const [cats, thoughts] = await Promise.all([
      sb.from("categories").select("id,key,name,color,created_at").order("created_at"),
      sb.from("thoughts").select("id,content,category_id,topics,priority,due_at,done,created_at").order("created_at"),
    ]);
    return { categories: check(cats) as Category[], thoughts: check(thoughts) as Thought[] };
  },
  async upsertCategory(c) {
    check(await supabase().from("categories").upsert(c));
  },
  async updateCategory(id, patch) {
    check(await supabase().from("categories").update(patch).eq("id", id));
  },
  async addThoughts(ts) {
    for (let i = 0; i < ts.length; i += 200) check(await supabase().from("thoughts").insert(ts.slice(i, i + 200)));
  },
  async updateThought(id, patch) {
    check(await supabase().from("thoughts").update(patch).eq("id", id));
  },
  async deleteThought(id) {
    check(await supabase().from("thoughts").delete().eq("id", id));
  },
  async clearAll() {
    const sb = supabase();
    check(await sb.from("thoughts").delete().not("id", "is", null));
    check(await sb.from("categories").delete().not("id", "is", null));
  },
};
