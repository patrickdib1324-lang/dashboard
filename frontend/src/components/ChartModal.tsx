import { useState, useMemo } from "react";
import { createPortal } from "react-dom";
import Chart, { MapDrill } from "./Chart";
import { buildBuilderOption, ChartId } from "../lib/builderChart";
import { buildQueryOption, queryChartInfo } from "../lib/queryChart";
import { GROUPABLE, OTHERS_LABEL, TOP_N } from "../lib/grouping";
import { rollUpLebanon, GOV_DISTRICTS } from "../lib/lebanon";

/**
 * Full-screen "big view" of a chart: the chart large + a details table showing
 * each row's value and its % of the total. Opened by clicking ⛶ on a chart.
 */
export default function ChartModal({
  title, subtitle, chartType, isSql, columns, rows, onClose,
}: {
  title: string; subtitle: string; chartType: ChartId; isSql: boolean;
  columns: string[]; rows: any[]; onClose: () => void;
}) {
  // Which columns are the label + the (first) numeric value — for the % table + grouping.
  let labelKey = "label";
  let valueKey = "value";
  if (isSql) {
    const info = queryChartInfo(columns, rows);
    labelKey = info.labelKey;
    valueKey = info.numericKeys[0] ?? "";
  }

  // "Others" drill-in: clicking Others shows its breakdown; you can keep drilling.
  const [drillPath, setDrillPath] = useState<any[][]>([]);
  const shownRows = drillPath.length ? drillPath[drillPath.length - 1] : rows;
  const drill = drillPath.length > 0;
  const othersRows = useMemo(() => {
    if (!GROUPABLE.has(chartType) || shownRows.length <= TOP_N + 1 || !valueKey) return [];
    return [...shownRows].sort((a, b) => Number(b[valueKey]) - Number(a[valueKey])).slice(TOP_N);
  }, [chartType, shownRows, valueKey]);

  // Memoized so zoom-driven re-renders don't rebuild the option (which would reset the zoom).
  // Always group (top 10 + Others) — so even the drilled "Others" view stays clean.
  const option = useMemo(
    () =>
      chartType !== "table" && shownRows.length > 0
        ? isSql
          ? buildQueryOption(chartType, columns, shownRows, true)
          : buildBuilderOption(chartType, shownRows, true)
        : null,
    [chartType, isSql, columns, shownRows]
  );
  // Which rows are currently visible (updated when the user zooms the chart).
  const [range, setRange] = useState<[number, number] | null>(null);
  const visRows = range ? rows.slice(range[0], range[1] + 1) : rows;
  const zoomed = !!range && (range[0] > 0 || range[1] < rows.length - 1);

  const total = valueKey ? visRows.reduce((sum, r) => sum + (Number(r[valueKey]) || 0), 0) : 0;

  // ---- Lebanon map: make the Details table follow the map's drill level ----
  const isMap = chartType === "map";
  // every region's value (with parents rolled up / children inherited), keyed by name
  const mapValues = useMemo(() => {
    const pairs = rows.map((r) =>
      isSql
        ? { name: String(r[labelKey]), value: Number(r[valueKey]) }
        : { name: String(r.label), value: Number(r.value) }
    );
    const m = new Map<string, number>();
    for (const d of rollUpLebanon(pairs)) m.set(d.name, d.value);
    return m;
  }, [rows, isSql, labelKey, valueKey]);
  const [mapDrill, setMapDrill] = useState<MapDrill | null>(null);
  // the child regions to list for the level currently shown on the map
  const mapChildNames = mapDrill ? mapDrill.names : Object.keys(GOV_DISTRICTS);
  const mapDetailRows = mapChildNames
    .map((name) => ({ name, value: mapValues.get(name) }))
    .filter((r) => r.value != null && !isNaN(Number(r.value))) as { name: string; value: number }[];
  const mapDetailTotal = mapDetailRows.reduce((s, r) => s + r.value, 0);
  const mapLevelLabel = !mapDrill || mapDrill.level === "gov"
    ? "all governorates"
    : mapDrill.level === "district"
    ? `${mapDrill.region} — districts`
    : `${mapDrill.region} — villages`;

  function onDataZoom(params: any) {
    const dz = params.batch ? params.batch[0] : params;
    let s = 0, e = rows.length - 1;
    if (dz.startValue != null && dz.endValue != null) {
      s = Math.round(dz.startValue); e = Math.round(dz.endValue);
    } else if (dz.start != null && dz.end != null) {
      s = Math.floor((dz.start / 100) * (rows.length - 1));
      e = Math.ceil((dz.end / 100) * (rows.length - 1));
    }
    setRange([Math.max(0, s), Math.min(rows.length - 1, e)]);
  }

  // The segment/bar/slice the user last clicked — shown as a detail panel; the modal stays open.
  const [sel, setSel] = useState<any>(null);
  function onChartClick(p: any) {
    // Clicking the "Others" slice drills into its breakdown (can repeat).
    if (p.name === OTHERS_LABEL && othersRows.length) { setDrillPath([...drillPath, othersRows]); setSel(null); return; }
    const rawVal = Array.isArray(p.value) ? p.value[p.value.length - 1] : p.value;
    const num = Number(rawVal);
    const pct = p.percent != null
      ? `${p.percent}%`
      : total && !isNaN(num) ? `${((num / total) * 100).toFixed(1)}%` : "—";
    setSel({
      name: p.name || p.seriesName || "item",
      series: p.seriesName,
      value: isNaN(num) ? String(rawVal) : num.toLocaleString(),
      pct,
      color: p.color,
    });
  }

  // Clicking "Others" in the legend also drills in (instead of just hiding it).
  function onLegend(p: any) {
    if (p.name === OTHERS_LABEL && othersRows.length) setDrillPath([...drillPath, othersRows]);
  }

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0, zIndex: 2000,
        background: "rgba(3,6,15,0.75)", backdropFilter: "blur(3px)",
        display: "flex", alignItems: "center", justifyContent: "center", padding: 24,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#111726", border: "1px solid #1e2940", borderRadius: 16,
          width: "min(1100px, 96vw)", maxHeight: "92vh",
          display: "flex", flexDirection: "column", overflow: "hidden",
          boxShadow: "0 30px 80px rgba(0,0,0,0.6)", color: "#e6ebf5",
        }}
      >
        {/* fixed header — never scrolls */}
        <div style={{
          flex: "none", padding: "14px 20px", background: "#0d1320", borderBottom: "1px solid #1e2940",
          display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap",
        }}>
          <button onClick={onClose}
            style={{ background: "linear-gradient(135deg,#2563eb,#1d4ed8)", color: "#fff", border: "none",
              borderRadius: 10, padding: "10px 20px", cursor: "pointer", fontWeight: 700, fontSize: 15 }}>
            ← Back to dashboard
          </button>
          <div style={{ textAlign: "right", minWidth: 0 }}>
            <div style={{ fontSize: 18, fontWeight: 800, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{title}</div>
            <div style={{ color: "#7d8aa5", fontSize: 12 }}>{subtitle}</div>
          </div>
        </div>

        {/* scrolling body */}
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 22px" }}>

        {/* clicked-segment detail — updates on each click, modal stays open */}
        <div style={{ minHeight: 46, marginBottom: 8 }}>
          {sel ? (
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap",
              background: "#0d1320", border: "1px solid #1e2940", borderRadius: 10, padding: "10px 14px" }}>
              <span style={{ width: 14, height: 14, borderRadius: 4, background: sel.color || "#3b82f6", display: "inline-block" }} />
              <b style={{ fontSize: 15 }}>{sel.name}</b>
              {sel.series && sel.series !== sel.name && <span style={{ color: "#7d8aa5" }}>· {sel.series}</span>}
              <span>value: <b style={{ color: "#3b82f6" }}>{sel.value}</b></span>
              <span>share: <b style={{ color: "#22c55e" }}>{sel.pct}</b></span>
              <button onClick={() => setSel(null)}
                style={{ marginLeft: "auto", background: "transparent", color: "#7d8aa5", border: "1px solid #1e2940", borderRadius: 8, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}>clear</button>
            </div>
          ) : (
            <div style={{ color: "#7d8aa5", fontSize: 13 }}>👆 Click a segment/bar/slice to see its details here (the view stays open).</div>
          )}
        </div>

        {/* drill banner */}
        {drill ? (
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <button onClick={() => setDrillPath(drillPath.slice(0, -1))}
              style={{ background: "transparent", color: "#3b82f6", border: "1px solid #1e2940", borderRadius: 8, padding: "6px 14px", cursor: "pointer", fontWeight: 700 }}>
              ← Back
            </button>
            <span style={{ color: "#7d8aa5", fontSize: 13 }}>
              Inside “Others” (level {drillPath.length}) — {shownRows.length} items.{othersRows.length ? " Click Others again to go deeper." : ""}
            </span>
          </div>
        ) : othersRows.length > 0 && (
          <div style={{ color: "#7d8aa5", fontSize: 12, marginBottom: 8 }}>Top {TOP_N} shown · click the <b style={{ color: "#e6ebf5" }}>Others</b> slice to see the rest.</div>
        )}

        {/* big chart */}
        {option ? (
          <Chart option={option} height={Math.round(window.innerHeight * 0.5)} onClick={onChartClick} onDataZoom={onDataZoom} onLegendSelect={onLegend} onMapDrill={setMapDrill} interactive />
        ) : (
          <div style={{ color: "#7d8aa5" }}>No chartable data — see the table below.</div>
        )}

        {isMap ? (
          /* map: the details table follows the region you drilled into */
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 18, marginBottom: 10, flexWrap: "wrap" }}>
              <h3 style={{ margin: 0, fontSize: 15 }}>Details</h3>
              <span style={{ color: "#3b82f6", fontSize: 12, fontWeight: 700 }}>📍 {mapLevelLabel}</span>
              <span style={{ color: "#7d8aa5", fontSize: 12 }}>— click a region on the map to drill in</span>
            </div>
            <div style={{ overflowX: "auto", maxHeight: 340, overflowY: "auto" }}>
              <table className="table">
                <thead><tr><th>region</th><th>value</th><th>% of shown</th></tr></thead>
                <tbody>
                  {mapDetailRows.map((r, i) => {
                    const pct = mapDetailTotal ? ((r.value / mapDetailTotal) * 100).toFixed(1) + "%" : "—";
                    return (
                      <tr key={i}>
                        <td>{r.name}</td>
                        <td>{r.value.toLocaleString()}</td>
                        <td>{pct}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div style={{ color: "#7d8aa5", fontSize: 12, marginTop: 8 }}>
              {mapDetailRows.length} region(s){mapDetailTotal ? ` · total ${mapDetailTotal.toLocaleString()}` : ""}
            </div>
          </>
        ) : (
          <>
        {/* details table with % of total — reflects the ZOOMED range */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 18, marginBottom: 10, flexWrap: "wrap" }}>
          <h3 style={{ margin: 0, fontSize: 15 }}>Details</h3>
          {zoomed ? (
            <>
              <span style={{ color: "#3b82f6", fontSize: 12, fontWeight: 700 }}>🔍 zoomed to {visRows.length} of {rows.length} rows</span>
              <button onClick={() => setRange(null)}
                style={{ background: "transparent", color: "#7d8aa5", border: "1px solid #1e2940", borderRadius: 8, padding: "3px 10px", cursor: "pointer", fontSize: 12 }}>reset zoom</button>
            </>
          ) : (
            <span style={{ color: "#7d8aa5", fontSize: 12 }}>zoom the chart to filter these to the visible range</span>
          )}
        </div>
        <div style={{ overflowX: "auto", maxHeight: 320, overflowY: "auto" }}>
          <table className="table">
            <thead>
              {isSql ? (
                <tr>{columns.map((c) => <th key={c}>{c}</th>)}{valueKey && <th>% of total</th>}</tr>
              ) : (
                <tr><th>{labelKey}</th><th>value</th><th>% of total</th></tr>
              )}
            </thead>
            <tbody>
              {visRows.map((r, i) => {
                const v = Number(r[valueKey]) || 0;
                const pct = total ? ((v / total) * 100).toFixed(1) + "%" : "—";
                return isSql ? (
                  <tr key={i}>
                    {columns.map((c) => <td key={c}>{String(r[c])}</td>)}
                    {valueKey && <td>{pct}</td>}
                  </tr>
                ) : (
                  <tr key={i}>
                    <td>{String(r.label)}</td>
                    <td>{Number(r.value).toLocaleString()}</td>
                    <td>{pct}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div style={{ color: "#7d8aa5", fontSize: 12, marginTop: 8 }}>
          {visRows.length} row(s){zoomed ? ` of ${rows.length}` : ""}{valueKey ? ` · total ${total.toLocaleString()}` : ""}
        </div>
          </>
        )}
        </div>{/* /scrolling body */}
      </div>
    </div>,
    document.body
  );
}
