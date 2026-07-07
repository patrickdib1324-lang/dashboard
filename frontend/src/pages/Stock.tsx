import { useEffect, useState } from "react";
import { api } from "../api/client";
import Chart from "../components/Chart";
import KpiCard, { money } from "../components/KpiCard";

export default function Stock({ days }: { days: number }) {
  const [summary, setSummary] = useState<any>({});
  const [low, setLow] = useState<any[]>([]);
  const [byCat, setByCat] = useState<any[]>([]);
  const [topValue, setTopValue] = useState<any[]>([]);
  const [health, setHealth] = useState<any[]>([]);
  const [prodByCat, setProdByCat] = useState<any[]>([]);

  useEffect(() => {
    api(`/stock/summary?days=${days}`).then(setSummary);
    api(`/stock/low?days=${days}`).then(setLow);
    api(`/stock/by-category?days=${days}`).then(setByCat);
    api(`/stock/top-value?days=${days}`).then(setTopValue);
    api(`/stock/health?days=${days}`).then(setHealth);
    api(`/stock/products-by-category`).then(setProdByCat); // product catalog count, not date-based
  }, [days]);

  return (
    <div>
      <h2>Stock</h2>
      <p style={{ color: "#6b7280", marginTop: -8 }}>
        Showing stock reconstructed as of <b>{days} day(s) ago</b> (7 = most recent, 180 ≈ opening stock).
      </p>

      <div className="kpi-row">
        <KpiCard label="Total units" value={Number(summary.total_units ?? 0).toLocaleString()} />
        <KpiCard label="Stock value" value={money(summary.stock_value)} />
        <KpiCard label="Low-stock items" value={Number(summary.low_stock_count ?? 0)} />
      </div>

      <div className="panel-grid">
        <div className="panel">
          <h3>15. Stock value by category</h3>
          <Chart
            option={{
              tooltip: { trigger: "axis" },
              xAxis: { type: "category", data: byCat.map((d) => d.category) },
              yAxis: { type: "value" },
              series: [{ type: "bar", data: byCat.map((d) => Number(d.value)) }],
              grid: { left: 70, right: 20, top: 20, bottom: 40 },
            }}
          />
        </div>

        <div className="panel">
          <h3>16. Stock units by category</h3>
          <Chart
            option={{
              tooltip: { trigger: "axis" },
              xAxis: { type: "category", data: byCat.map((d) => d.category) },
              yAxis: { type: "value" },
              series: [{ type: "bar", data: byCat.map((d) => Number(d.units)) }],
              grid: { left: 60, right: 20, top: 20, bottom: 40 },
            }}
          />
        </div>
      </div>

      <div className="panel-grid">
        <div className="panel">
          <h3>17. Top products by stock value</h3>
          <Chart
            option={{
              tooltip: { trigger: "axis" },
              xAxis: { type: "value" },
              yAxis: { type: "category", data: topValue.map((d) => d.name).reverse() },
              series: [{ type: "bar", data: topValue.map((d) => Number(d.value)).reverse() }],
              grid: { left: 120, right: 20, top: 20, bottom: 40 },
            }}
          />
        </div>

        <div className="panel">
          <h3>18. Stock health (healthy vs low)</h3>
          <Chart
            option={{
              tooltip: { trigger: "item" },
              series: [
                {
                  type: "pie",
                  radius: ["40%", "70%"],
                  data: health.map((d) => ({ name: d.status, value: Number(d.products) })),
                },
              ],
            }}
          />
        </div>
      </div>

      <div className="panel">
        <h3>19. Number of products per category</h3>
        <Chart
          option={{
            tooltip: { trigger: "axis" },
            xAxis: { type: "category", data: prodByCat.map((d) => d.category) },
            yAxis: { type: "value" },
            series: [{ type: "bar", data: prodByCat.map((d) => Number(d.products)) }],
            grid: { left: 50, right: 20, top: 20, bottom: 40 },
          }}
        />
      </div>

      <div className="panel">
        <h3>⚠️ Low stock — needs reordering</h3>
        <table className="table">
          <thead>
            <tr><th>SKU</th><th>Product</th><th>Category</th><th>Qty</th><th>Reorder at</th></tr>
          </thead>
          <tbody>
            {low.length === 0 && (
              <tr><td colSpan={5} style={{ textAlign: "center", color: "#888" }}>All stock healthy 🎉</td></tr>
            )}
            {low.map((r) => (
              <tr key={r.sku}>
                <td>{r.sku}</td>
                <td>{r.name}</td>
                <td>{r.category}</td>
                <td className="danger">{r.quantity}</td>
                <td>{r.reorder_level}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
