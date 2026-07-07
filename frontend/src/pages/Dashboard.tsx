import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { buildQuery } from "../api/client";
import Chart from "../components/Chart";
import { buildBuilderOption } from "../lib/builderChart";
import { SavedQuery, listSavedQueries, deleteQuery } from "../lib/savedQueries";

const SOURCE_LABELS: Record<string, string> = {
  v_sales: "Sales",
  v_purchases: "Purchases",
  v_stock: "Stock",
};

// One saved query → re-runs /build with the live date range, then renders its chart.
function SavedCard({ q, days, onDelete }: { q: SavedQuery; days: number; onDelete: () => void }) {
  const [rows, setRows] = useState<any[]>([]);
  const [sql, setSql] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    buildQuery({
      source: q.spec.source,
      dimension: q.spec.dimension,
      grain: q.spec.grain,
      aggregation: q.spec.aggregation,
      measure: q.spec.measure,
      timeColumn: q.spec.useDateFilter ? q.spec.timeColumn : null,
      days: q.spec.useDateFilter ? days : null,
      havingOp: q.spec.havingOp,
      havingValue: q.spec.havingValue,
      limit: q.spec.limit,
    })
      .then((res) => {
        if (!alive) return;
        if (res.error) { setError(res.error); setRows([]); setSql(""); }
        else { setRows(res.rows ?? []); setSql(res.sql ?? ""); }
      })
      .catch((e) => alive && setError(e.message ?? "Request failed — is the backend running on :4000?"))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [q.id, days]);

  const canChart = rows.length > 0;
  const meta = `${SOURCE_LABELS[q.spec.source] ?? q.spec.source} · ${q.spec.aggregation}${
    q.spec.measure ? " " + q.spec.measure : ""
  } by ${q.spec.dimension}${q.spec.useDateFilter ? ` · last ${days}d` : ""}`;

  return (
    <div className="panel" style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
        <div>
          <h3 style={{ margin: 0 }}>{q.name}</h3>
          <div style={{ color: "#9ca3af", fontSize: 12, marginTop: 2 }}>{meta}</div>
        </div>
        <button
          onClick={onDelete}
          title="Delete this saved query"
          style={{
            background: "#fff", color: "#dc2626", border: "1px solid #fca5a5",
            borderRadius: 8, padding: "4px 10px", cursor: "pointer", fontWeight: 600, fontSize: 13,
          }}
        >
          🗑 Delete
        </button>
      </div>

      <div style={{ marginTop: 12, minHeight: 300 }}>
        {loading ? (
          <div style={{ color: "#6b7280" }}>Loading…</div>
        ) : error ? (
          <div style={{ color: "#b91c1c" }}><b>Error:</b> {error}</div>
        ) : rows.length === 0 ? (
          <div style={{ color: "#6b7280" }}>No rows matched.</div>
        ) : q.chartType !== "table" && canChart ? (
          <Chart option={buildBuilderOption(q.chartType, rows)} height={300} />
        ) : (
          <div style={{ overflowX: "auto", maxHeight: 300, overflowY: "auto" }}>
            <table className="table">
              <thead><tr><th>{q.spec.dimension}</th><th>value</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}><td>{String(r.label)}</td><td>{Number(r.value).toLocaleString()}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {sql && (
        <code style={{ fontSize: 11, color: "#94a3b8", marginTop: 8, whiteSpace: "pre-wrap" }}>{sql}</code>
      )}
    </div>
  );
}

export default function Dashboard({ days }: { days: number }) {
  const [items, setItems] = useState<SavedQuery[]>([]);

  useEffect(() => { setItems(listSavedQueries()); }, []);

  function remove(id: string) {
    deleteQuery(id);
    setItems(listSavedQueries());
  }

  return (
    <div>
      <h2>Dashboard <span style={{ fontSize: 14, color: "#6b7280", fontWeight: 400 }}>— your saved queries</span></h2>
      <p style={{ color: "#6b7280", marginTop: -8 }}>
        Every query you save in the <Link to="/builder">Builder</Link> shows up here and re-runs live with the date range above.
      </p>

      {items.length === 0 ? (
        <div className="panel" style={{ color: "#6b7280" }}>
          No saved queries yet. Go to the <Link to="/builder">Builder</Link>, run a query, then click
          {" "}<b>💾 Save to dashboard</b>.
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(420px, 1fr))", gap: 18 }}>
          {items.map((q) => (
            <SavedCard key={q.id} q={q} days={days} onDelete={() => remove(q.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
