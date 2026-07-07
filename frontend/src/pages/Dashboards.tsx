import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { explorerBuild, explorerQuery, dashboardsList, dashboardUpdate, dashboardDelete, dashboardsClearAll } from "../api/client";
import Chart from "../components/Chart";
import ChartModal from "../components/ChartModal";
import { buildBuilderOption, CHART_TYPES, ChartId } from "../lib/builderChart";
import { buildQueryOption, queryChartInfo, detectTimeColumn } from "../lib/queryChart";
import { GROUPABLE, OTHERS_LABEL, TOP_N } from "../lib/grouping";
import { Dashboard, DashChart } from "../lib/dashboards";
import { getToken, getUsername, isAdmin, canEdit } from "../lib/auth";

const editInput: React.CSSProperties = {
  padding: "6px 9px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 13,
  background: "var(--black)", color: "var(--text)",
};

// One chart in a dashboard → re-runs live against the database.
// "build" charts re-run the Explore spec; "sql" charts re-run the saved query.
function ChartCard({ chart, days, editing, onPatch, onRemove, onMove }: {
  chart: DashChart; days: number; editing: boolean;
  onPatch: (patch: Partial<DashChart>) => void; onRemove: () => void;
  onMove: (delta: number) => void;
}) {
  const [rows, setRows] = useState<any[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [zoom, setZoom] = useState(false);
  const isSql = chart.kind === "sql";
  // date column: stored on save, or auto-detected from the first result (for older charts)
  const [liveTC, setLiveTC] = useState<string | null | undefined>(undefined);
  const timeCol = isSql ? (chart.timeColumn ?? liveTC ?? null) : null;

  useEffect(() => {
    let alive = true;
    setLoading(true); setError("");
    let req;
    if (isSql) {
      // substitute :days, then (if the chart has a date column) wrap it so the date range filters it
      let sql = (chart.sql ?? "").replace(/:days\b/g, String(days)).replace(/;\s*$/, "").trim();
      if (timeCol) {
        const t = chart.conn?.type ?? "postgres";
        const col = t === "mysql" || t === "mariadb" ? `\`${timeCol}\`` : t === "sqlserver" ? `[${timeCol}]` : `"${timeCol}"`;
        const cond =
          t === "mysql" || t === "mariadb" ? `${col} >= NOW() - INTERVAL ${days} DAY`
          : t === "sqlserver" ? `${col} >= DATEADD(day, -${days}, GETDATE())`
          : `${col} >= now() - (${days} || ' days')::interval`;
        sql = `SELECT * FROM (\n${sql}\n) _sub WHERE ${cond}`;
      }
      req = explorerQuery(chart.db ?? "", sql, chart.conn);
    } else {
      // build charts: always filter by the date range when the table has a time column
      req = explorerBuild({
        db: chart.spec!.db,
        table: chart.spec!.table,
        dimension: chart.spec!.dimension,
        grain: chart.spec!.grain,
        aggregation: chart.spec!.aggregation,
        measure: chart.spec!.measure,
        timeColumn: chart.spec!.timeColumn,
        days: chart.spec!.timeColumn ? days : null,
        havingOp: chart.spec!.havingOp,
        havingValue: chart.spec!.havingValue,
        limit: chart.spec!.limit,
      }, chart.conn);
    }
    req
      .then((res) => {
        if (!alive) return;
        if (res.error) { setError(res.error); setRows([]); setColumns([]); }
        else {
          setRows(res.rows ?? []); setColumns(res.columns ?? []);
          // older SQL charts: no stored date column → detect one so the date range can filter it next time
          if (isSql && chart.timeColumn == null && liveTC === undefined) {
            const tc = detectTimeColumn(res.columns ?? [], res.rows ?? []);
            if (tc) setLiveTC(tc); else setLiveTC(null);
          }
        }
      })
      .catch((e) => alive && setError(e.message ?? "Request failed"))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chart.id, days, timeCol]);

  const subtitle = isSql ? `${chart.db} · SQL` : `${chart.spec!.db} / ${chart.spec!.table}`;

  // "Others" drill-in, right on the card. Clicking the Others slice/legend shows its breakdown.
  const [drillPath, setDrillPath] = useState<any[][]>([]);
  useEffect(() => { setDrillPath([]); }, [rows, chart.chartType]); // reset when data/type changes
  const valueKey = isSql ? (queryChartInfo(columns, rows).numericKeys[0] ?? "") : "value";
  const shownRows = drillPath.length ? drillPath[drillPath.length - 1] : rows;
  const othersRows =
    GROUPABLE.has(chart.chartType) && shownRows.length > TOP_N + 1 && valueKey
      ? [...shownRows].sort((a, b) => Number(b[valueKey]) - Number(a[valueKey])).slice(TOP_N)
      : [];
  function drillOthers(p: any) {
    if (p?.name === OTHERS_LABEL && othersRows.length) setDrillPath((d) => [...d, othersRows]);
  }

  const option = chart.chartType !== "table" && shownRows.length > 0
    ? (isSql ? buildQueryOption(chart.chartType, columns, shownRows) : buildBuilderOption(chart.chartType, shownRows))
    : null;

  return (
    <div className="panel">
      {editing ? (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
          <input value={chart.title} onChange={(e) => onPatch({ title: e.target.value })}
            style={{ ...editInput, flex: 1, minWidth: 160 }} />
          <select value={chart.chartType} onChange={(e) => onPatch({ chartType: e.target.value as ChartId })} style={editInput}>
            {CHART_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          <button onClick={() => onMove(-1)} title="Move left"
            style={{ background: "transparent", color: "#9fb0c9", border: "1px solid var(--border)", borderRadius: 8, padding: "6px 9px", cursor: "pointer", fontWeight: 700, fontSize: 13 }}>◀</button>
          <button onClick={() => onMove(1)} title="Move right"
            style={{ background: "transparent", color: "#9fb0c9", border: "1px solid var(--border)", borderRadius: 8, padding: "6px 9px", cursor: "pointer", fontWeight: 700, fontSize: 13 }}>▶</button>
          <button onClick={onRemove} title="Remove this graph"
            style={{ background: "transparent", color: "#f87171", border: "1px solid #f87171", borderRadius: 8, padding: "6px 10px", cursor: "pointer", fontWeight: 700, fontSize: 13 }}>
            ✕
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <h3 style={{ marginTop: 0, marginBottom: 0 }}>{chart.title}</h3>
          <button onClick={() => setZoom(true)} title="Open big view with details"
            style={{ background: "transparent", color: "#3b82f6", border: "1px solid #1e2940", borderRadius: 8, padding: "5px 10px", cursor: "pointer", fontWeight: 700, fontSize: 13 }}>
            ⛶ Expand
          </button>
        </div>
      )}
      <div style={{ color: "#9ca3af", fontSize: 12, marginTop: editing ? 0 : 6, marginBottom: 6, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <span>{subtitle}</span>
        {drillPath.length > 0 && (
          <button onClick={() => setDrillPath((d) => d.slice(0, -1))}
            style={{ background: "transparent", color: "#3b82f6", border: "1px solid #1e2940", borderRadius: 6, padding: "2px 8px", cursor: "pointer", fontSize: 11, fontWeight: 700 }}>
            ← Back (Others)
          </button>
        )}
        {drillPath.length === 0 && othersRows.length > 0 && (
          <span style={{ color: "#7d8aa5" }}>· click “Others” to drill in</span>
        )}
      </div>
      <div style={{ minHeight: 280 }}>
        {loading ? <div style={{ color: "#6b7280" }}>Loading…</div>
          : error ? <div style={{ color: "#f87171" }}><b>Error:</b> {error}</div>
          : rows.length === 0 ? <div style={{ color: "#6b7280" }}>No rows.</div>
          : option
            ? <Chart option={option} height={280} onClick={drillOthers} onLegendSelect={drillOthers} />
            : (
              <div style={{ overflowX: "auto", maxHeight: 280, overflowY: "auto" }}>
                <table className="table">
                  <thead><tr>{(isSql ? columns : ["label", "value"]).map((c) => <th key={c}>{c}</th>)}</tr></thead>
                  <tbody>{rows.map((r, i) => (
                    <tr key={i}>{(isSql ? columns : ["label", "value"]).map((c) => <td key={c}>{String(r[c])}</td>)}</tr>
                  ))}</tbody>
                </table>
              </div>
            )}
      </div>

      {zoom && (
        <ChartModal
          title={chart.title}
          subtitle={subtitle}
          chartType={chart.chartType}
          isSql={isSql}
          columns={isSql ? columns : ["label", "value"]}
          rows={rows}
          onClose={() => setZoom(false)}
        />
      )}
    </div>
  );
}

export default function Dashboards({ days }: { days: number }) {
  const token = getToken();
  const me = (getUsername() ?? "").toLowerCase();
  const admin = isAdmin();
  const iCanEdit = canEdit();

  const [items, setItems] = useState<Dashboard[]>([]);
  const [openId, setOpenId] = useState<number>(-1);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load(keepOpen = openId) {
    setLoading(true); setError("");
    try {
      const res = await dashboardsList(token);
      if (res.error) { setError(res.error); setItems([]); return; }
      const all: Dashboard[] = res.dashboards ?? [];
      setItems(all);
      setOpenId(all.some((d) => d.id === keepOpen) ? keepOpen : (all[0]?.id ?? -1));
    } catch (e: any) {
      setError(e.message ?? "Failed to load dashboards.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const open = items.find((d) => d.id === openId);
  // can this user edit the OPEN dashboard? (admin any; editor only their own)
  const canEditOpen = !!open && (admin || (iCanEdit && open.owner.toLowerCase() === me));

  async function remove(d: Dashboard) {
    if (!window.confirm(`Delete dashboard "${d.name}"?`)) return;
    const res = await dashboardDelete(token, d.id);
    if (res.error) { setError(res.error); return; }
    load(openId === d.id ? -1 : openId);
  }

  // Clear all: a normal user wipes their own; an admin wipes EVERYONE's.
  async function clearAll() {
    const msg = admin
      ? `Delete ALL dashboards of ALL users (${items.length})? This cannot be undone.`
      : `Delete ALL your dashboards (${items.length})? This cannot be undone.`;
    if (!window.confirm(msg)) return;
    const res = await dashboardsClearAll(token);
    if (res.error) { setError(res.error); return; }
    load(-1);
  }

  // ---- editing the open dashboard (persisted to the DB) ----
  async function saveOpen(updated: Dashboard) {
    setItems((arr) => arr.map((d) => (d.id === updated.id ? updated : d))); // optimistic
    const res = await dashboardUpdate(token, updated.id, updated.name, updated.charts);
    if (res.error) { setError(res.error); load(); }
  }
  function patchChart(chartId: string, patch: Partial<DashChart>) {
    if (!open) return;
    saveOpen({ ...open, charts: open.charts.map((c) => (c.id === chartId ? { ...c, ...patch } : c)) });
  }
  function removeChart(chartId: string) {
    if (!open) return;
    saveOpen({ ...open, charts: open.charts.filter((c) => c.id !== chartId) });
  }
  function moveChart(chartId: string, delta: number) {
    if (!open) return;
    const arr = [...open.charts];
    const i = arr.findIndex((c) => c.id === chartId);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    saveOpen({ ...open, charts: arr });
  }
  function renameOpen(name: string) {
    if (!open) return;
    saveOpen({ ...open, name });
  }

  return (
    <div>
      <h2>Dashboards <span style={{ fontSize: 14, color: "#6b7280", fontWeight: 400 }}>
        — {admin ? "everyone's dashboards" : "your dashboards"}</span></h2>
      <p style={{ color: "#6b7280", marginTop: -8 }}>
        {admin ? "As admin you can see and manage every user's dashboards." :
          iCanEdit ? <>Build dashboards in <Link to="/explore">Explore</Link>; they save here and re-run with the date range above.</> :
          <>You can <b>create</b> dashboards; ask an admin for <b>edit</b> rights to change existing ones.</>}
      </p>

      {error && <div className="panel" style={{ borderLeft: "4px solid #dc2626", color: "#f87171" }}><b>Error:</b> {error}</div>}

      {loading ? <div className="panel" style={{ color: "#6b7280" }}>Loading dashboards…</div>
        : items.length === 0 ? (
        <div className="panel" style={{ color: "#6b7280" }}>
          No dashboards yet.{iCanEdit && <> Go to <Link to="/explore">Explore</Link>, build some charts, and save them.</>}
        </div>
      ) : (
        <>
          {/* dashboard selector */}
          <div className="panel" style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            {items.map((d) => (
              <span key={d.id} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <button className={openId === d.id ? "range active" : "range"} onClick={() => { setOpenId(d.id); setEditing(false); }}>
                  📊 {d.name} <span style={{ opacity: 0.7 }}>({d.charts.length})</span>
                  {admin && <span style={{ opacity: 0.7, fontSize: 11 }}> · {d.owner}</span>}
                </button>
                {(admin || d.owner.toLowerCase() === me) && (
                  <button onClick={() => remove(d)} title="Delete dashboard"
                    style={{ border: "none", background: "none", color: "#dc2626", cursor: "pointer", fontWeight: 700 }}>🗑</button>
                )}
              </span>
            ))}
            <button onClick={clearAll} title={admin ? "Delete ALL dashboards of ALL users" : "Delete ALL your dashboards"}
              style={{ marginLeft: "auto", background: "transparent", color: "#dc2626", border: "1px solid #dc2626",
                borderRadius: 8, padding: "6px 14px", cursor: "pointer", fontWeight: 700 }}>
              🗑 Clear all{admin ? " (all users)" : ""}
            </button>
          </div>

          {/* edit toolbar for the open dashboard (only if allowed) */}
          {open && canEditOpen && (
            <div className="panel" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <button onClick={() => setEditing((e) => !e)}
                style={{ background: editing ? "#16a34a" : "transparent", color: editing ? "#fff" : "#3b82f6",
                  border: `1px solid ${editing ? "#16a34a" : "#3b82f6"}`, borderRadius: 8, padding: "8px 18px", cursor: "pointer", fontWeight: 700 }}>
                {editing ? "✓ Done" : "✎ Edit graphs"}
              </button>
              {editing && (
                <>
                  <span style={{ color: "#6b7280", fontSize: 13 }}>Dashboard name:</span>
                  <input value={open.name} onChange={(e) => renameOpen(e.target.value)}
                    style={{ ...editInput, width: 220 }} />
                  <span style={{ color: "#9ca3af", fontSize: 12 }}>Rename graphs, change chart type, reorder, or remove — saved automatically.</span>
                </>
              )}
            </div>
          )}

          {/* the open dashboard's charts */}
          {open && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(440px, 1fr))", gap: 18 }}>
              {open.charts.map((c) => (
                <ChartCard key={c.id} chart={c} days={days} editing={editing && canEditOpen}
                  onPatch={(patch) => patchChart(c.id, patch)}
                  onRemove={() => removeChart(c.id)}
                  onMove={(delta) => moveChart(c.id, delta)} />
              ))}
              {open.charts.length === 0 && (
                <div className="panel" style={{ color: "#6b7280" }}>This dashboard has no graphs.</div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
