// Keep the top-N items of a chart and roll everything else into an "Others" bucket.
// Used so pie/share charts stay readable (top 10 + Others) instead of dozens of tiny slices.

export const OTHERS_LABEL = "Others";
export const TOP_N = 10;

// Chart types where "top N + Others" makes sense (categorical / share-of-total).
// Line/area/step/scatter are left out — they're usually time/sequence-ordered, where
// grouping by value would scramble the axis.
export const GROUPABLE = new Set([
  "pie", "doughnut", "rose", "funnel", "treemap", "sunburst", "polar",
  "bar", "hbar", "stacked", "hstacked",
]);

/**
 * Sort items by value (desc), keep the top n, and append one item that sums the rest.
 * `makeOthers(sum)` builds the extra item in the caller's shape. Returns the grouped
 * list plus the raw "others" items (for drill-in).
 */
export function groupTop<T extends { value: any }>(
  items: T[], n: number, makeOthers: (sum: number) => T
): { items: T[]; others: T[] } {
  if (!items || items.length <= n + 1) return { items, others: [] };
  const sorted = [...items].sort((a, b) => Number(b.value) - Number(a.value));
  const top = sorted.slice(0, n);
  const others = sorted.slice(n);
  const sum = others.reduce((s, r) => s + (Number(r.value) || 0), 0);
  return { items: [...top, makeOthers(sum)], others };
}
