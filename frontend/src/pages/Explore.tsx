import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { explorerTables, explorerColumns, explorerBuild, dashboardCreate } from "../api/client";
import Chart from "../components/Chart";
import { CHART_TYPES, ChartId, buildBuilderOption } from "../lib/builderChart";
import { DashChart, ChartSpec, newChartId } from "../lib/dashboards";
import { getConnection } from "../lib/connection";
import { getToken } from "../lib/auth";

type Field = { name: string; role: "time" | "measure" | "dimension" };
type Table = { name: string; type: string };

const AGGS = ["count", "sum", "avg", "min", "max"];
const GRAINS = ["raw", "day", "week", "month"];
const HAVING_OPS = [
  { v: "", label: "(no filter)" },
  { v: ">", label: "greater than" },
  { v: ">=", label: "≥" },
  { v: "<", label: "less than" },
  { v: "<=", label: "≤" },
  { v: "=", label: "equals" },
];

const sel: React.CSSProperties = { padding: "7px 10px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 14, background: "var(--black)", color: "var(--text)" };

export default function Explore({ days, db, onChangeDb }: { days: number; db: string; onChangeDb: () => void }) {
  const navigate = useNavigate();
  const token = getToken();

  // ---- tables of the chosen database ----
  const [tables, setTables] = useState<Table[]>([]);
  const [table, setTable] = useState("");
  const [tablesError, setTablesError] = useState("");

  // ---- fields + builder ----
  const [fields, setFields] = useState<Field[]>([]);
  const [aggregation, setAggregation] = useState("count");
  const [measure, setMeasure] = useState("");
  const [dimension, setDimension] = useState("");
  const [grain, setGrain] = useState("month");
  const [useDateFilter, setUseDateFilter] = useState(true);
  const [havingOp, setHavingOp] = useState("");
  const [havingValue, setHavingValue] = useState("");
  const [chartType, setChartType] = useState<ChartId>("bar");

  // ---- preview ----
  const [rows, setRows] = useState<any[]>([]);
  const [sql, setSql] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasRun, setHasRun] = useState(false);

  // ---- working dashboard ----
  const [charts, setCharts] = useState<DashChart[]>([]);
  const [dashName, setDashName] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  // load the tables of the chosen database
  useEffect(() => {
    setTable(""); setFields([]); setRows([]); setHasRun(false); setError(""); setTablesError("");
    explorerTables(db).then((res) => {
      if (res.error) setTablesError(res.error);
      else setTables(res.tables ?? []);
    }).catch((e) => setTablesError(e.message ?? "Could not load tables."));
  }, [db]);

  const dims = fields.filter((f) => f.role === "dimension" || f.role === "time");
  const measures = fields.filter((f) => f.role === "measure");
  const timeCol = fields.find((f) => f.role === "time")?.name ?? null;
  const dimIsTime = dims.find((f) => f.name === dimension)?.role === "time";
  const measureNeeded = aggregation !== "count";

  function pickTable(name: string) {
    setTable(name);
    setRows([]); setHasRun(false); setError("");
    explorerColumns(db, name).then((res) => {
      if (res.error) { setError(res.error); setFields([]); return; }
      const fs: Field[] = res.fields ?? [];
      setFields(fs);
      const d = fs.find((f) => f.role === "dimension") ?? fs.find((f) => f.role === "time");
      const m = fs.find((f) => f.role === "measure");
      setDimension(d ? d.name : "");
      setMeasure(m ? m.name : "");
      setAggregation("count");
      setChartType("bar");
    });
  }

  function currentSpec(): ChartSpec {
    const hv = havingValue.trim();
    return {
      db, table, dimension, grain,
      aggregation, measure: measureNeeded ? measure : null,
      useDateFilter, timeColumn: timeCol,
      havingOp: havingOp || null,
      havingValue: havingOp && hv !== "" && !isNaN(Number(hv)) ? Number(hv) : null,
      limit: 50,
    };
  }

  async function run() {
    if (!table) { setError("Pick a table."); return; }
    if (!dims.some((f) => f.name === dimension)) { setError("Pick a field to group by."); return; }
    if (measureNeeded && !measures.some((f) => f.name === measure)) {
      setError(`Pick a numeric field to ${aggregation}.`); return;
    }
    setHasRun(true); setLoading(true); setError(""); setSavedMsg("");
    try {
      const spec = currentSpec();
      const res = await explorerBuild({
        ...spec,
        timeColumn: useDateFilter ? timeCol : null,
        days: useDateFilter ? days : null,
      });
      if (res.error) { setError(res.error); setRows([]); setSql(""); }
      else { setRows(res.rows ?? []); setSql(res.sql ?? ""); }
    } catch (e: any) {
      setError(e.message ?? "Request failed — is the backend running?");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (hasRun) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days]);

  function addChart() {
    if (rows.length === 0) { setError("Run the preview first (it needs at least one row), then add it."); return; }
    const defaultTitle = `${aggregation}${measureNeeded ? " " + measure : ""} of ${table} by ${dimension}`;
    const chart: DashChart = {
      id: newChartId(),
      title: defaultTitle,
      chartType,
      spec: currentSpec(),
      conn: getConnection() ?? undefined,  // remember which server/db this came from
    };
    setCharts((c) => [...c, chart]);
    setError("");
    setSavedMsg(`✓ Added — ${charts.length + 1} chart${charts.length ? "s" : ""} in this dashboard. Scroll down to name & save it.`);
  }

  function updateChartTitle(id: string, title: string) {
    setCharts((c) => c.map((x) => (x.id === id ? { ...x, title } : x)));
  }

  function removeChart(id: string) {
    setCharts((c) => c.filter((x) => x.id !== id));
  }

  async function save() {
    if (charts.length === 0) { setError("Add at least one chart before saving."); return; }
    const name = dashName.trim();
    if (!name) { setError("Type a dashboard name in the box below, then click Save."); return; }
    const res = await dashboardCreate(token, name, charts);
    if (res.error) { setError(res.error); return; }
    setCharts([]);
    setDashName("");
    navigate(`/dashboards`);
  }

  const canChart = rows.length > 0;

  return (
    <div>
      {/* working database banner */}
      <div className="panel" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <span style={{ color: "#6b7280", fontSize: 13 }}>Working on database</span>
          <div style={{ fontSize: 20, fontWeight: 800 }}>🗄️ {db}</div>
        </div>
        <button onClick={onChangeDb} className="range">↔ Change database</button>
      </div>

      <h2 style={{ marginTop: 18 }}>Build a dashboard <span style={{ fontSize: 14, color: "#6b7280", fontWeight: 400 }}>— pick a table, build charts, save</span></h2>
      <p style={{ color: "#6b7280", marginTop: -8 }}>
        Choose a table, build charts from it, add them to a dashboard, and save. Everything here is <b>read-only</b>.
      </p>

      {/* ---- step 1: table ---- */}
      <div className="panel">
        <h3>1. Choose a table or view</h3>
        {tablesError && <div style={{ color: "#f87171" }}><b>Error:</b> {tablesError}</div>}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {tables.map((t) => (
            <button key={t.name} className={table === t.name ? "range active" : "range"}
              onClick={() => pickTable(t.name)} title={t.type}>
              {t.type === "VIEW" ? "👁️" : "📄"} {t.name}
            </button>
          ))}
          {tables.length === 0 && !tablesError && <span style={{ color: "#9ca3af" }}>Loading tables…</span>}
        </div>
      </div>

      {/* ---- step 2: build a chart ---- */}
      {table && fields.length > 0 && (
        <>
          <div className="panel" style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-end" }}>
            <div style={{ width: "100%", marginBottom: -4 }}><h3 style={{ margin: 0 }}>2. Build a chart from {table}</h3></div>

            <label>
              <div className="lbl">Measure</div>
              <select style={sel} value={aggregation} onChange={(e) => setAggregation(e.target.value)}>
                {AGGS.map((a) => <option key={a} value={a}>{a === "count" ? "Count of rows" : a.toUpperCase()}</option>)}
              </select>
            </label>

            {measureNeeded && (
              <label>
                <div className="lbl">of field</div>
                <select style={sel} value={measure} onChange={(e) => setMeasure(e.target.value)}>
                  {measures.map((f) => <option key={f.name} value={f.name}>{f.name}</option>)}
                </select>
              </label>
            )}

            <label>
              <div className="lbl">Group by</div>
              <select style={sel} value={dimension} onChange={(e) => setDimension(e.target.value)}>
                {dims.map((f) => <option key={f.name} value={f.name}>{f.name}{f.role === "time" ? " (date)" : ""}</option>)}
              </select>
            </label>

            {dimIsTime && (
              <label>
                <div className="lbl">Per</div>
                <select style={sel} value={grain} onChange={(e) => setGrain(e.target.value)}>
                  {GRAINS.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </label>
            )}

            <label>
              <div className="lbl">Having (filter)</div>
              <select style={sel} value={havingOp} onChange={(e) => setHavingOp(e.target.value)}>
                {HAVING_OPS.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
              </select>
            </label>

            {havingOp && (
              <label>
                <div className="lbl">value</div>
                <input type="number" style={{ ...sel, width: 120 }} value={havingValue}
                  onChange={(e) => setHavingValue(e.target.value)} placeholder="e.g. 1000" />
              </label>
            )}

            {timeCol && (
              <label style={{ alignSelf: "center" }}>
                <input type="checkbox" checked={useDateFilter} onChange={(e) => setUseDateFilter(e.target.checked)} />
                {" "}last {days} days
              </label>
            )}
          </div>

          {/* chart type + run */}
          <div className="panel">
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
              <span style={{ color: "#6b7280", fontSize: 13, marginRight: 6 }}>Chart type:</span>
              {CHART_TYPES.map((t) => (
                <button key={t.id} className={chartType === t.id ? "range active" : "range"} onClick={() => setChartType(t.id)}>
                  {t.label}
                </button>
              ))}
            </div>
            <div style={{ marginTop: 14, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <button onClick={run} disabled={loading}
                style={{ background: "#2563eb", color: "white", border: "none", padding: "10px 28px", borderRadius: 8, cursor: "pointer", fontWeight: 700 }}>
                {loading ? "Running…" : "▶ Run preview"}
              </button>
              <button onClick={addChart} disabled={!canChart}
                style={{ background: "transparent", color: "#22c55e", border: "1px solid #22c55e", padding: "10px 22px", borderRadius: 8, cursor: canChart ? "pointer" : "not-allowed", fontWeight: 700, opacity: canChart ? 1 : 0.5 }}>
                ➕ Add chart to dashboard
              </button>
              {savedMsg && <span style={{ color: "#16a34a", fontWeight: 600 }}>✓ {savedMsg}</span>}
            </div>
          </div>

          {error && (
            <div className="panel" style={{ borderLeft: "4px solid #dc2626", color: "#f87171" }}><b>Error:</b> {error}</div>
          )}

          {/* preview */}
          {hasRun && rows.length > 0 && (
            <div className="panel">
              {chartType !== "table" && canChart ? (
                <Chart option={buildBuilderOption(chartType, rows)} height={360} />
              ) : (
                <div style={{ overflowX: "auto", maxHeight: 360, overflowY: "auto" }}>
                  <table className="table">
                    <thead><tr><th>{dimension}</th><th>value</th></tr></thead>
                    <tbody>{rows.map((r, i) => (
                      <tr key={i}><td>{String(r.label)}</td><td>{Number(r.value).toLocaleString()}</td></tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
              <code style={{ fontSize: 12, color: "#94a3b8", whiteSpace: "pre-wrap" }}>{sql}</code>
            </div>
          )}
          {hasRun && !loading && !error && rows.length === 0 && (
            <div className="panel" style={{ color: "#6b7280" }}>No rows matched.</div>
          )}
        </>
      )}

      {/* ---- working dashboard ---- */}
      {charts.length > 0 && (
        <div className="panel" style={{ borderLeft: "4px solid #16a34a" }}>
          <h3>📊 Dashboard in progress — {charts.length} chart{charts.length > 1 ? "s" : ""}</h3>
          <div style={{ margin: "0 0 14px" }}>
            {charts.map((c) => (
              <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
                <input value={c.title} onChange={(e) => updateChartTitle(c.id, e.target.value)}
                  style={{ ...sel, width: 280 }} />
                <span style={{ color: "#9ca3af", fontSize: 12 }}>{c.spec?.table} · {c.chartType}</span>
                <button onClick={() => removeChart(c.id)}
                  style={{ border: "none", background: "none", color: "#dc2626", cursor: "pointer", fontWeight: 700 }}>✕ remove</button>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", borderTop: "1px solid var(--border)", paddingTop: 14 }}>
            <input style={{ ...sel, width: 240 }} value={dashName} onChange={(e) => setDashName(e.target.value)}
              placeholder="Dashboard name (e.g. Sales overview)" />
            <button onClick={save}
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
