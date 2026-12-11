export type Priority = "alta" | "media" | "baja";

export interface Category {
  id: string;
  /** Stable machine key (e.g. "pendiente"); user-created categories get a slug. */
  key: string;
  name: string;
  color: string;
  created_at: string;
}

export interface Thought {
  id: string;
  content: string;
  category_id: string;
  topics: string[];
  priority: Priority;
  due_at: string | null;
  done: boolean;
  created_at: string;
}

export interface Classification {
  categoryKey: string;
  categoryName: string;
  topics: string[];
  priority: Priority;
  due_at: string | null;
}

export type View = "capture" | "space" | "clarity" | "recap";
