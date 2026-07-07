import { useEffect, useState } from "react";
import { api } from "../api/client";
import Chart from "../components/Chart";
import KpiCard, { money } from "../components/KpiCard";

export default function Purchases({ days }: { days: number }) {
  const [summary, setSummary] = useState<any>({});
  const [overTime, setOverTime] = useState<any[]>([]);
  const [bySupplier, setBySupplier] = useState<any[]>([]);
  const [byCat, setByCat] = useState<any[]>([]);
  const [topProducts, setTopProducts] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);

  useEffect(() => {
    api(`/purchases/summary?days=${days}`).then(setSummary);
    api(`/purchases/spend-over-time?days=${days}`).then(setOverTime);
    api(`/purchases/by-supplier?days=${days}`).then(setBySupplier);
    api(`/purchases/by-category?days=${days}`).then(setByCat);
    api(`/purchases/top-products?days=${days}&limit=10`).then(setTopProducts);
    api(`/purchases/orders-over-time?days=${days}`).then(setOrders);
  }, [days]);

  return (
    <div>
      <h2>Purchases</h2>

      <div className="kpi-row">
        <KpiCard label="Total spend" value={money(summary.spend)} />
        <KpiCard label="Orders" value={Number(summary.orders ?? 0).toLocaleString()} />
        <KpiCard label="Avg order value" value={money(summary.avg_order_value)} />
      </div>

      <div className="panel">
        <h3>10. Spend over time</h3>
        <Chart
          option={{
            tooltip: { trigger: "axis" },
            xAxis: { type: "category", data: overTime.map((d) => d.day) },
            yAxis: { type: "value" },
            series: [{ type: "bar", data: overTime.map((d) => d.spend) }],
            grid: { left: 60, right: 20, top: 20, bottom: 40 },
          }}
        />
      </div>

      <div className="panel-grid">
        <div className="panel">
          <h3>11. Spend by supplier</h3>
          <Chart
            option={{
              tooltip: { trigger: "item" },
              series: [
                {
                  type: "pie",
                  radius: "65%",
                  data: bySupplier.map((d) => ({ name: d.supplier, value: Number(d.spend) })),
                },
              ],
            }}
          />
        </div>

        <div className="panel">
          <h3>12. Spend by category</h3>
          <Chart
            option={{
              tooltip: { trigger: "axis" },
              xAxis: { type: "category", data: byCat.map((d) => d.category) },
              yAxis: { type: "value" },
              series: [{ type: "bar", data: byCat.map((d) => Number(d.spend)) }],
              grid: { left: 70, right: 20, top: 20, bottom: 40 },
            }}
          />
        </div>
      </div>

      <div className="panel">
        <h3>13. Top purchased products by spend</h3>
        <Chart
          option={{
            tooltip: { trigger: "axis" },
            xAxis: { type: "value" },
            yAxis: { type: "category", data: topProducts.map((d) => d.name).reverse() },
            series: [{ type: "bar", data: topProducts.map((d) => Number(d.spend)).reverse() }],
            grid: { left: 120, right: 20, top: 20, bottom: 40 },
          }}
        />
      </div>

      <div className="panel">
        <h3>14. Purchase orders per day</h3>
        <Chart
          option={{
            tooltip: { trigger: "axis" },
            xAxis: { type: "category", data: orders.map((d) => d.day) },
            yAxis: { type: "value" },
            series: [{ type: "line", smooth: true, areaStyle: {}, data: orders.map((d) => Number(d.orders)) }],
            grid: { left: 50, right: 20, top: 20, bottom: 40 },
          }}
        />
      </div>
    </div>
  );
}
