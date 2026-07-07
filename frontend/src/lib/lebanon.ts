// Lebanon administrative hierarchy, derived straight from the map GeoJSON so the
// three levels always stay consistent:
//   governorate (ADM1) -> district / caza (ADM2) -> municipality / town (ADM3)
// Used to drill the map down level by level.
import districtsGeo from "./lebanon-districts.geo.json";
import townsGeo from "./lebanon-towns.geo.json";

// gov -> [districts]
export const GOV_DISTRICTS: Record<string, string[]> = {};
for (const f of (districtsGeo as any).features) {
  const g = f.properties.gov, n = f.properties.name;
  if (!g || !n) continue;
  (GOV_DISTRICTS[g] ||= []).push(n);
}

// district -> [towns/municipalities]
export const DISTRICT_TOWNS: Record<string, string[]> = {};
for (const f of (townsGeo as any).features) {
  const d = f.properties.district, n = f.properties.name;
  if (!d || !n) continue;
  (DISTRICT_TOWNS[d] ||= []).push(n);
}

export function isGovernorate(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(GOV_DISTRICTS, name);
}

// A district can be drilled only if we actually have town shapes for it.
export function isDistrict(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(DISTRICT_TOWNS, name);
}

/**
 * Spread values across the hierarchy so a region and its parts are coloured
 * together, whichever level your query provides. Works in BOTH directions:
 *
 *   UP  — a district/governorate with no value = the SUM of its parts that have data
 *         (so village data lights up the district & governorate that contain it).
 *   DOWN— a village/district with no value inherits its nearest region that DOES
 *         have a value (so governorate/district data colours every village inside it).
 *
 * Explicit values always win over inherited/summed ones.
 *
 * Each returned item also carries:
 *   own — true if the value came straight from the query (not summed/inherited)
 *   lvl — "gov" | "district" | "village"
 * so the map can label all governorates/districts but only the villages that
 * actually have their own data (otherwise a region's 100+ villages overlap).
 */
export type LebRegionValue = { name: string; value: number; own: boolean; lvl: "gov" | "district" | "village" };

export function rollUpLebanon(pairs: { name: string; value: number }[]): LebRegionValue[] {
  const explicit = new Map<string, number>();
  for (const p of pairs) {
    const n = Number(p.value);
    if (p.name && !isNaN(n)) explicit.set(String(p.name), n);
  }
  const v = new Map<string, number>(explicit);

  // ---- UP: parent = sum of the children that have data ----
  for (const d in DISTRICT_TOWNS) {
    if (explicit.has(d)) continue;
    let sum = 0, any = false;
    for (const t of DISTRICT_TOWNS[d]) if (explicit.has(t)) { sum += explicit.get(t)!; any = true; }
    if (any) v.set(d, sum);
  }
  for (const g in GOV_DISTRICTS) {
    if (explicit.has(g)) continue;
    let sum = 0, any = false;
    for (const d of GOV_DISTRICTS[g]) if (v.has(d)) { sum += v.get(d)!; any = true; }
    if (any) v.set(g, sum);
  }

  // ---- DOWN: fill empty parts from the nearest region that has a value ----
  for (const g in GOV_DISTRICTS) {
    const gv = explicit.get(g); // only an explicit governorate value is pushed down
    for (const d of GOV_DISTRICTS[g]) {
      const dv = explicit.has(d) ? explicit.get(d)! : gv; // district's own value, else governorate's
      if (!v.has(d) && dv != null) v.set(d, dv);
      for (const t of DISTRICT_TOWNS[d] || []) {
        if (!v.has(t) && dv != null) v.set(t, dv);
      }
    }
  }

  const lvlOf = (name: string): LebRegionValue["lvl"] =>
    Object.prototype.hasOwnProperty.call(GOV_DISTRICTS, name)
      ? "gov"
      : Object.prototype.hasOwnProperty.call(DISTRICT_TOWNS, name)
      ? "district"
      : "village";

  return Array.from(v, ([name, value]) => ({ name, value, own: explicit.has(name), lvl: lvlOf(name) }));
}
