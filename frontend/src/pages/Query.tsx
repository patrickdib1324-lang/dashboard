import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { explorerQuery, explorerTables } from "../api/client";
import Chart from "../components/Chart";
import { buildQueryOption, queryChartInfo, detectTimeColumn } from "../lib/queryChart";
import { DashChart, newChartId } from "../lib/dashboards";
import { dashboardCreate } from "../api/client";
import { getToken } from "../lib/auth";
import { getConnection } from "../lib/connection";

// The one example that always works, used as the starting query.
const LIST_TABLES_SQL =
  "SELECT table_name\nFROM information_schema.tables\nWHERE table_schema = 'public'\nORDER BY table_name";

// Builds ready-to-run examples using a REAL table name from the chosen database.
function buildExamples(t: string) {
  const q = `"${t}"`; // quote so names with capitals work (e.g. "MyTable")
  return [
    { label: "List all tables", sql: LIST_TABLES_SQL },
    { label: `Preview ${t}`, sql: `SELECT * FROM ${q} LIMIT 100` },
    { label: `Columns of ${t}`, sql: `SELECT column_name, data_type\nFROM information_schema.columns\nWHERE table_schema = 'public' AND table_name = '${t}'\nORDER BY ordinal_position` },
    { label: `Count rows in ${t}`, sql: `SELECT count(*) AS rows FROM ${q}` },
  ];
}

// All available chart types — this is the list that "increases your options".
const CHART_TYPES = [
  { id: "table", label: "📋 Table" },
  { id: "bar", label: "📊 Bar" },
  { id: "hbar", label: "📊 Horizontal bar" },
  { id: "line", label: "📈 Line" },
  { id: "area", label: "📈 Area" },
  { id: "stacked", label: "📊 Stacked bar" },
  { id: "pie", label: "🥧 Pie" },
  { id: "doughnut", label: "🍩 Doughnut" },
  { id: "scatter", label: "⚬ Scatter" },
  { id: "funnel", label: "🔻 Funnel" },
  { id: "rose", label: "🌹 Rose" },
  { id: "hstacked", label: "📊 H-stacked" },
  { id: "step", label: "📉 Step line" },
  { id: "radar", label: "🕸️ Radar" },
  { id: "gauge", label: "⏲️ Gauge" },
  { id: "treemap", label: "🟦 Treemap" },
  { id: "sunburst", label: "☀️ Sunburst" },
  { id: "heatmap", label: "🔥 Heatmap" },
  { id: "polar", label: "🎯 Polar bar" },
] as const;

type ChartId = (typeof CHART_TYPES)[number]["id"];

export default function Query({ days, db }: { days: number; db: string }) {
  const token = getToken();
  const [sql, setSql] = useState(LIST_TABLES_SQL);
  const [firstTable, setFirstTable] = useState<string>("");

  // Grab a real table name from the chosen database so the examples actually run.
  useEffect(() => {
    explorerTables(db).then((res) => {
      const first = res?.tables?.[0]?.name;
      if (first) setFirstTable(first);
    }).catch(() => {});
  }, [db]);

  const examples = buildExamples(firstTable || "your_table");
  const [columns, setColumns] = useState<string[]>([]);
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [chartType, setChartType] = useState<ChartId>("bar");
  const hasRun = useRef(false);
  const [lastSql, setLastSql] = useState("");

  // save-to-dashboard state
  const navigate = useNavigate();
  const [charts, setCharts] = useState<DashChart[]>([]);
  const [dashName, setDashName] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  async function run() {
    hasRun.current = true;
    setLoading(true);
    setError("");
    setSavedMsg("");
    setLastSql(sql); // remember the exact query that produced these results
    try {
      // The date-range buttons fill in the :days token wherever you put it.
      const finalSql = sql.replace(/:days\b/g, String(days));
      const res = await explorerQuery(db, finalSql);
      if (res.error) {
        setError(res.error);
        setColumns([]);
        setRows([]);
      } else {
        setColumns(res.columns ?? []);
        setRows(res.rows ?? []);
      }
    } catch (e: any) {
      setError(e.message ?? "Request failed — is the backend running on :4000?");
    } finally {
      setLoading(false);
    }
  }

  // Re-run automatically when the date range changes (so :days takes effect live).
  useEffect(() => {
    if (hasRun.current) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days]);

  const { labelKey, numericKeys, canChart } = queryChartInfo(columns, rows);

  function addChart() {
    if (!canChart) { setError("Run a query that returns a label + at least one numeric column first."); return; }
    const defaultTitle = `${numericKeys.join(", ")} by ${labelKey}`;
    const chart: DashChart = {
      id: newChartId(),
      title: defaultTitle,
      chartType,
      kind: "sql",
      db,
      sql: lastSql || sql,
      timeColumn: detectTimeColumn(columns, rows), // lets the date range filter this chart
      conn: getConnection() ?? undefined,          // remember which server/db this came from
    };
    setCharts((c) => [...c, chart]);
    setError("");
    setSavedMsg(`✓ Added — ${charts.length + 1} chart${charts.length ? "s" : ""} in this dashboard. Name & save it below.`);
  }

  function updateChartTitle(id: string, title: string) {
    setCharts((c) => c.map((x) => (x.id === id ? { ...x, title } : x)));
  }
  function removeChart(id: string) {
    setCharts((c) => c.filter((x) => x.id !== id));
  }
  async function saveDash() {
    if (charts.length === 0) { setError("Add at least one chart before saving."); return; }
    const name = dashName.trim();
    if (!name) { setError("Type a dashboard name, then Save."); return; }
    const res = await dashboardCreate(token, name, charts);
    if (res.error) { setError(res.error); return; }
    setCharts([]); setDashName("");
    navigate("/dashboards");
  }

  return (
    <div>
      <h2>Query <span style={{ fontSize: 14, color: "#6b7280", fontWeight: 400 }}>— manual SQL on 🗄️ {db}</span></h2>
      <p style={{ color: "#6b7280", marginTop: -8 }}>
        Type a read-only <b>SELECT</b> query against <b>{db}</b>, run it, then pick from {CHART_TYPES.length} chart types below.
        Put <code>:days</code> in your SQL and the date-range buttons fill it in (currently <b>{days}</b>).
      </p>

      <div className="panel">
        <div style={{ marginBottom: 8 }}>
          {examples.map((ex) => (
            <button key={ex.label} className="range" style={{ marginRight: 8, marginBottom: 6 }} onClick={() => setSql(ex.sql)}>
              {ex.label}
            </button>
          ))}
        </div>

        <textarea
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          spellCheck={false}
          style={{
            width: "100%", minHeight: 130, fontFamily: "monospace", fontSize: 14,
            padding: 12, borderRadius: 8, border: "1px solid var(--border)", resize: "vertical",
            background: "var(--black)", color: "var(--text)",
          }}
        />

        <div style={{ marginTop: 10 }}>
          <button
            onClick={run}
            disabled={loading}
            style={{
              background: "#2563eb", color: "white", border: "none", padding: "8px 22px",
              borderRadius: 8, cursor: "pointer", fontWeight: 600,
            }}
          >
            {loading ? "Running…" : "▶ Run"}
          </button>
        </div>
      </div>

      {error && (
        <div className="panel" style={{ borderLeft: "4px solid #dc2626", color: "#f87171" }}>
          <b>Error:</b> {error}
        </div>
      )}

      {rows.length > 0 && (
        <div className="panel">
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
            <span style={{ color: "#6b7280", fontSize: 13, alignSelf: "center", marginRight: 6 }}>Chart type:</span>
            {CHART_TYPES.map((t) => {
              const disabled = t.id !== "table" && !canChart;
              return (
                <button
                  key={t.id}
                  disabled={disabled}
                  title={disabled ? "Need at least one numeric column to chart this" : ""}
                  className={chartType === t.id ? "range active" : "range"}
                  style={{ opacity: disabled ? 0.4 : 1 }}
                  onClick={() => setChartType(t.id)}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {chartType !== "table" && canChart ? (
            <Chart option={buildQueryOption(chartType, columns, rows)} height={400} />
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="table">
                <thead>
                  <tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i}>{columns.map((c) => <td key={c}>{String(r[c])}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div style={{ color: "#9ca3af", fontSize: 12, marginTop: 8 }}>
            {rows.length} row(s) · label: <b>{labelKey}</b>
            {numericKeys.length > 0 && <> · values: <b>{numericKeys.join(", ")}</b></>}
          </div>

          <div style={{ marginTop: 14, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <button onClick={addChart} disabled={!canChart}
              style={{ background: "transparent", color: "#22c55e", border: "1px solid #22c55e", padding: "9px 20px",
                borderRadius: 8, cursor: canChart ? "pointer" : "not-allowed", fontWeight: 700, opacity: canChart ? 1 : 0.5 }}>
              ➕ Add graph to dashboard
            </button>
            {savedMsg && <span style={{ color: "#22c55e", fontWeight: 600 }}>{savedMsg}</span>}
          </div>
        </div>
      )}

      {/* ---- working dashboard (charts added from queries) ---- */}
      {charts.length > 0 && (
        <div className="panel" style={{ borderLeft: "4px solid #22c55e" }}>
          <h3>📊 Dashboard in progress — {charts.length} graph{charts.length > 1 ? "s" : ""}</h3>
          <div style={{ margin: "0 0 14px" }}>
            {charts.map((c) => (
              <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
                <input value={c.title} onChange={(e) => updateChartTitle(c.id, e.target.value)}
                  style={{ padding: "7px 10px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 14, width: 300, background: "var(--black)", color: "var(--text)" }} />
                <span style={{ color: "#9ca3af", fontSize: 12 }}>{c.db} · SQL · {c.chartType}</span>
                <button onClick={() => removeChart(c.id)}
                  style={{ border: "none", background: "none", color: "#f87171", cursor: "pointer", fontWeight: 700 }}>✕ remove</button>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", borderTop: "1px solid var(--border)", paddingTop: 14 }}>
            <input value={dashName} onChange={(e) => setDashName(e.target.value)} placeholder="Dashboard name"
              style={{ padding: "7px 10px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 14, width: 240, background: "var(--black)", color: "var(--text)" }} />
            <button onClick={saveDash}
              style={{ background: "#16a34a", color: "white", border: "none", padding: "10px 26px", borderRadius: 8, cursor: "pointer", fontWeight: 700 }}>
              💾 Save dashboard
            </button>
            <span style={{ color: "#6b7280", fontSize: 13 }}>→ then open the 📊 Dashboards tab</span>
          </div>
        </div>
      )}
    </div>
  );
}
