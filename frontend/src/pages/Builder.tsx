import { useEffect, useState } from "react";
import { api, buildQuery } from "../api/client";
import Chart from "../components/Chart";
import { CHART_TYPES, ChartId, buildBuilderOption } from "../lib/builderChart";
import { saveQuery } from "../lib/savedQueries";

type Field = { name: string; role: "time" | "measure" | "dimension" };
type Source = { name: string; fields: Field[] };

const SOURCE_LABELS: Record<string, string> = {
  v_sales: "Sales",
  v_purchases: "Purchases",
  v_stock: "Stock",
};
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

export default function Builder({ days }: { days: number }) {
  const [sources, setSources] = useState<Source[]>([]);
  const [source, setSource] = useState("");
  const [dimension, setDimension] = useState("");
  const [grain, setGrain] = useState("month");
  const [aggregation, setAggregation] = useState("sum");
  const [measure, setMeasure] = useState("");
  const [useDateFilter, setUseDateFilter] = useState(true);
  const [havingOp, setHavingOp] = useState("");
  const [havingValue, setHavingValue] = useState("");

  const [chartType, setChartType] = useState<ChartId>("bar");
  const [rows, setRows] = useState<any[]>([]);
  const [sql, setSql] = useState("");
  const [hasRun, setHasRun] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  // Load the data sources once.
  useEffect(() => {
    api("/meta/sources").then((s: Source[]) => {
      setSources(s);
      if (s[0]) setSource(s[0].name);
    });
  }, []);

  const current = sources.find((s) => s.name === source);
  // Hide id columns — summing/grouping by them is meaningless (and a common mistake).
  const usable = (f: Field) => !f.name.endsWith("_id");
  const dims = current?.fields.filter((f) => (f.role === "dimension" || f.role === "time") && usable(f)) ?? [];
  const measures = current?.fields.filter((f) => f.role === "measure" && usable(f)) ?? [];
  const timeCol = current?.fields.find((f) => f.role === "time")?.name;
  const dimIsTime = dims.find((f) => f.name === dimension)?.role === "time";

  // When the source changes, pick sensible default dimension + measure.
  useEffect(() => {
    if (!current) return;
    const d = current.fields.find((f) => f.role === "dimension") ?? dims[0];
    const m = measures[0];
    setDimension(d ? d.name : "");
    setMeasure(m ? m.name : "");
    setAggregation(m ? "sum" : "count");
  }, [source]);

  // Runs only when the user presses "Run" (or, after the first run, when the
  // date range changes) — so the user picks everything first, then sees the result.
  async function run() {
    const needMeasure = aggregation !== "count";
    if (!source) { setError("Pick a data source."); return; }
    if (!dims.some((f) => f.name === dimension)) { setError("Pick a field to group by."); return; }
    if (needMeasure && !measures.some((f) => f.name === measure)) {
      setError(`Pick a numeric field to ${aggregation}.`); return;
    }
    const hv = havingValue.trim();
    setHasRun(true);
    setLoading(true);
    setError("");
    setSavedMsg("");
    try {
      const res = await buildQuery({
        source, dimension, grain,
        aggregation, measure: needMeasure ? measure : null,
        timeColumn: useDateFilter ? timeCol : null,
        days: useDateFilter ? days : null,
        havingOp: havingOp || null,
        havingValue: havingOp && hv !== "" && !isNaN(Number(hv)) ? Number(hv) : null,
        limit: 50,
      });
      if (res.error) { setError(res.error); setRows([]); setSql(""); }
      else { setRows(res.rows ?? []); setSql(res.sql ?? ""); }
    } catch (e: any) {
      setError(e.message ?? "Request failed — is the backend running on :4000?");
    } finally {
      setLoading(false);
    }
  }

  // After the first run, keep the result in sync with the date-range buttons.
  useEffect(() => {
    if (hasRun) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days]);

  const canChart = rows.length > 0;

  // Persist the current query (spec + chart type) to the browser so it shows up
  // on the Dashboard page. Only enabled once a query has run successfully.
  function save() {
    const name = window.prompt("Name this saved query:", "");
    if (name === null) return; // cancelled
    const trimmed = name.trim();
    if (!trimmed) return;
    const needMeasure = aggregation !== "count";
    saveQuery({
      name: trimmed,
      chartType,
      spec: {
        source,
        dimension,
        grain,
        aggregation,
        measure: needMeasure ? measure : null,
        useDateFilter,
        timeColumn: timeCol ?? null,
        havingOp: havingOp || null,
        havingValue:
          havingOp && havingValue.trim() !== "" && !isNaN(Number(havingValue))
            ? Number(havingValue)
            : null,
        limit: 50,
      },
    });
    setSavedMsg(`Saved “${trimmed}” to your Dashboard.`);
  }

  const sel: React.CSSProperties = { padding: "7px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 14 };
  const measureNeeded = aggregation !== "count";

  return (
    <div>
      <h2>Builder <span style={{ fontSize: 14, color: "#6b7280", fontWeight: 400 }}>— no SQL needed</span></h2>
      <p style={{ color: "#6b7280", marginTop: -8 }}>
        Build a query step by step: choose the data, how to measure it, how to group it, an optional filter — then pick a chart.
      </p>

      {/* ---- step-by-step selectors ---- */}
      <div className="panel" style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-end" }}>
        <label>
          <div className="lbl">1. Data</div>
          <select style={sel} value={source} onChange={(e) => setSource(e.target.value)}>
            {sources.map((s) => <option key={s.name} value={s.name}>{SOURCE_LABELS[s.name] ?? s.name}</option>)}
          </select>
        </label>

        <label>
          <div className="lbl">2. Measure</div>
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
          <div className="lbl">3. Group by</div>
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
          <div className="lbl">4. Having (filter result)</div>
          <select style={sel} value={havingOp} onChange={(e) => setHavingOp(e.target.value)}>
            {HAVING_OPS.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
          </select>
        </label>

        {havingOp && (
          <label>
            <div className="lbl">value</div>
            <input
              type="number"
              style={{ ...sel, width: 130 }}
              value={havingValue}
              onChange={(e) => setHavingValue(e.target.value)}
              placeholder="e.g. 1000"
            />
          </label>
        )}

        {timeCol && (
          <label style={{ alignSelf: "center" }}>
            <input type="checkbox" checked={useDateFilter} onChange={(e) => setUseDateFilter(e.target.checked)} />
            {" "}limit to last {days} days
          </label>
        )}

      </div>

      {/* ---- step 5: pick the chart you want ---- */}
      <div className="panel">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
          <span style={{ color: "#6b7280", fontSize: 13, marginRight: 6 }}>5. Chart type:</span>
          {CHART_TYPES.map((t) => (
            <button
              key={t.id}
              className={chartType === t.id ? "range active" : "range"}
              onClick={() => setChartType(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ---- run it ---- */}
      <div style={{ marginBottom: 22, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <button
          onClick={run}
          disabled={loading}
          style={{
            background: "#2563eb", color: "white", border: "none", padding: "11px 34px",
            borderRadius: 8, cursor: "pointer", fontWeight: 700, fontSize: 15,
          }}
        >
          {loading ? "Running…" : "▶ Run"}
        </button>

        <button
          onClick={save}
          disabled={!hasRun || loading || !!error || rows.length === 0}
          title={hasRun && rows.length > 0 ? "Save this query to your Dashboard" : "Run a query first"}
          style={{
            background: "#fff", color: "#2563eb", border: "1px solid #2563eb", padding: "11px 24px",
            borderRadius: 8, cursor: hasRun && rows.length > 0 ? "pointer" : "not-allowed",
            fontWeight: 700, fontSize: 15, opacity: hasRun && rows.length > 0 ? 1 : 0.5,
          }}
        >
          💾 Save to dashboard
        </button>

        {savedMsg && <span style={{ color: "#16a34a", fontWeight: 600 }}>✓ {savedMsg}</span>}
      </div>

      {error && (
        <div className="panel" style={{ borderLeft: "4px solid #dc2626", color: "#b91c1c" }}>
          <b>Error:</b> {error}
        </div>
      )}

      {hasRun && !loading && !error && rows.length === 0 && (
        <div className="panel" style={{ color: "#6b7280" }}>No rows matched your selections.</div>
      )}

      {/* ---- result ---- */}
      {hasRun && rows.length > 0 && (
        <>
          <div className="panel">
            {chartType !== "table" && canChart ? (
              <Chart option={buildBuilderOption(chartType, rows)} height={400} />
            ) : (
              <div style={{ overflowX: "auto", maxHeight: 400, overflowY: "auto" }}>
                <table className="table">
                  <thead><tr><th>{dimension}</th><th>value</th></tr></thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i}><td>{String(r.label)}</td><td>{Number(r.value).toLocaleString()}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="panel" style={{ background: "#0f172a", color: "#cbd5e1" }}>
            <h3 style={{ color: "#94a3b8" }}>Generated SQL (read-only, for learning)</h3>
            <code style={{ fontSize: 13, whiteSpace: "pre-wrap" }}>{sql}</code>
          </div>
        </>
      )}
    </div>
  );
}
