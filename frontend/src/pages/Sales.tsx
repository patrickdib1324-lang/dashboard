import { useEffect, useState } from "react";
import { api } from "../api/client";
import Chart from "../components/Chart";
import KpiCard, { money } from "../components/KpiCard";

export default function Sales({ days }: { days: number }) {
  const [summary, setSummary] = useState<any>({});
  const [overTime, setOverTime] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [top, setTop] = useState<any[]>([]);
  const [byCat, setByCat] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [weekday, setWeekday] = useState<any[]>([]);
  const [profit, setProfit] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [revVsSpend, setRevVsSpend] = useState<any[]>([]);

  useEffect(() => {
    api(`/sales/summary?days=${days}`).then(setSummary);
    api(`/sales/revenue-over-time?days=${days}`).then(setOverTime);
    api(`/sales/orders-over-time?days=${days}`).then(setOrders);
    api(`/sales/top-products?days=${days}&limit=10`).then(setTop);
    api(`/sales/by-category?days=${days}`).then(setByCat);
    api(`/sales/top-customers?days=${days}&limit=10`).then(setCustomers);
    api(`/sales/by-weekday?days=${days}`).then(setWeekday);
    api(`/sales/profit-by-category?days=${days}`).then(setProfit);
    api(`/sales/units-by-category?days=${days}`).then(setUnits);
    api(`/overview/revenue-vs-spend?days=${days}`).then(setRevVsSpend);
  }, [days]);

  return (
    <div>
      <h2>Sales</h2>

      <div className="kpi-row">
        <KpiCard label="Revenue" value={money(summary.revenue)} />
        <KpiCard label="Orders" value={Number(summary.orders ?? 0).toLocaleString()} />
        <KpiCard label="Avg order value" value={money(summary.avg_order_value)} />
      </div>

      <div className="panel">
        <h3>1. Revenue over time</h3>
        <Chart
          option={{
            tooltip: { trigger: "axis" },
            xAxis: { type: "category", data: overTime.map((d) => d.day) },
            yAxis: { type: "value" },
            series: [{ type: "line", smooth: true, areaStyle: {}, data: overTime.map((d) => d.revenue) }],
            grid: { left: 60, right: 20, top: 20, bottom: 40 },
          }}
        />
      </div>

      <div className="panel">
        <h3>2. Orders per day</h3>
        <Chart
          option={{
            tooltip: { trigger: "axis" },
            xAxis: { type: "category", data: orders.map((d) => d.day) },
            yAxis: { type: "value" },
            series: [{ type: "line", smooth: true, data: orders.map((d) => d.orders) }],
            grid: { left: 50, right: 20, top: 20, bottom: 40 },
          }}
        />
      </div>

      <div className="panel-grid">
        <div className="panel">
          <h3>3. Top products by revenue</h3>
          <Chart
            option={{
              tooltip: { trigger: "axis" },
              xAxis: { type: "value" },
              yAxis: { type: "category", data: top.map((d) => d.name).reverse() },
              series: [{ type: "bar", data: top.map((d) => d.revenue).reverse() }],
              grid: { left: 120, right: 20, top: 20, bottom: 40 },
            }}
          />
        </div>

        <div className="panel">
          <h3>4. Revenue by category</h3>
          <Chart
            option={{
              tooltip: { trigger: "item" },
              series: [
                {
                  type: "pie",
                  radius: ["40%", "70%"],
                  data: byCat.map((d) => ({ name: d.category, value: Number(d.revenue) })),
                },
              ],
            }}
          />
        </div>
      </div>

      <div className="panel-grid">
        <div className="panel">
          <h3>5. Top customers by revenue</h3>
          <Chart
            option={{
              tooltip: { trigger: "axis" },
              xAxis: { type: "value" },
              yAxis: { type: "category", data: customers.map((d) => d.name).reverse() },
              series: [{ type: "bar", data: customers.map((d) => d.revenue).reverse() }],
              grid: { left: 110, right: 20, top: 20, bottom: 40 },
            }}
          />
        </div>

        <div className="panel">
          <h3>6. Revenue by day of week</h3>
          <Chart
            option={{
              tooltip: { trigger: "axis" },
              xAxis: { type: "category", data: weekday.map((d) => d.weekday) },
              yAxis: { type: "value" },
              series: [{ type: "bar", data: weekday.map((d) => d.revenue) }],
              grid: { left: 60, right: 20, top: 20, bottom: 40 },
            }}
          />
        </div>
      </div>

      <div className="panel-grid">
        <div className="panel">
          <h3>7. Profit by category</h3>
          <Chart
            option={{
              tooltip: { trigger: "axis" },
              xAxis: { type: "category", data: profit.map((d) => d.category) },
              yAxis: { type: "value" },
              series: [{ type: "bar", data: profit.map((d) => Number(d.profit)) }],
              grid: { left: 70, right: 20, top: 20, bottom: 40 },
            }}
          />
        </div>

        <div className="panel">
          <h3>8. Units sold by category</h3>
          <Chart
            option={{
              tooltip: { trigger: "item" },
              series: [
                {
                  type: "pie",
                  radius: ["40%", "70%"],
                  data: units.map((d) => ({ name: d.category, value: Number(d.units) })),
                },
              ],
            }}
          />
        </div>
      </div>

      <div className="panel">
        <h3>9. Revenue vs purchase spend</h3>
        <Chart
          option={{
            tooltip: { trigger: "axis" },
            legend: { data: ["revenue", "spend"], bottom: 0 },
            xAxis: { type: "category", data: revVsSpend.map((d) => d.day) },
            yAxis: { type: "value" },
            series: [
              { name: "revenue", type: "line", smooth: true, data: revVsSpend.map((d) => Number(d.revenue)) },
              { name: "spend", type: "line", smooth: true, data: revVsSpend.map((d) => Number(d.spend)) },
            ],
            grid: { left: 60, right: 20, top: 20, bottom: 50 },
          }}
        />
      </div>
    </div>
  );
}
