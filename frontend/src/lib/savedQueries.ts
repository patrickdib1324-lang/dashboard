// Saved Builder queries, persisted in the browser (localStorage). Each saved
// query keeps everything needed to re-run the /build endpoint later — except
// `days`, which the Dashboard fills in live from the date-range selector.
import type { ChartId } from "./builderChart";

export type SavedSpec = {
  source: string;
  dimension: string;
  grain: string;
  aggregation: string;
  measure: string | null;
  useDateFilter: boolean;
  timeColumn: string | null;
  havingOp: string | null;
  havingValue: number | null;
  limit: number;
};

export type SavedQuery = {
  id: string;
  name: string;
  chartType: ChartId;
  spec: SavedSpec;
  createdAt: number;
};

const KEY = "bi-platform.savedQueries.v1";

export function listSavedQueries(): SavedQuery[] {
  try {
    const raw = localStorage.getItem(KEY);
    const arr = raw ? (JSON.parse(raw) as SavedQuery[]) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function persist(items: SavedQuery[]) {
  localStorage.setItem(KEY, JSON.stringify(items));
}

export function saveQuery(q: Omit<SavedQuery, "id" | "createdAt">): SavedQuery {
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : String(Date.now()) + Math.random().toString(36).slice(2);
  const item: SavedQuery = { ...q, id, createdAt: Date.now() };
  persist([item, ...listSavedQueries()]);
  return item;
}

export function deleteQuery(id: string) {
  persist(listSavedQueries().filter((q) => q.id !== id));
}
