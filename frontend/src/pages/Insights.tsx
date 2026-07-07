import { useEffect, useState } from "react";
import { api } from "../api/client";
import Chart from "../components/Chart";

// Each entry = one chart. This is how 21 charts stay maintainable: config, not copy-paste.
type Cfg = {
  n: number;
  title: string;
  path: string;
  type: "bar" | "hbar" | "line" | "area" | "pie" | "doughnut" | "scatterxy";
  x: string;      // label / x key
  y?: string;     // value / y key
  yx?: string;    // for scatterxy: x numeric key
};

const CHARTS: Cfg[] = [
  // sales trends
  { n: 20, title: "Monthly revenue", path: "/insights/monthly-revenue", type: "bar", x: "month", y: "revenue" },
  { n: 21, title: "Cumulative revenue", path: "/insights/cumulative-revenue", type: "area", x: "day", y: "cumulative" },
  { n: 22, title: "Avg order value over time", path: "/insights/avg-order-value", type: "line", x: "day", y: "avg_value" },
  { n: 23, title: "Orders by hour of day", path: "/insights/orders-by-hour", type: "bar", x: "hour", y: "orders" },
  { n: 24, title: "Top products by units", path: "/insights/top-products-units", type: "hbar", x: "name", y: "units" },
  { n: 25, title: "Worst-selling products", path: "/insights/worst-products", type: "hbar", x: "name", y: "revenue" },
  { n: 26, title: "Sales line-items by category", path: "/insights/sales-count-by-category", type: "pie", x: "category", y: "line_items" },
  // purchase trends
  { n: 27, title: "Monthly spend", path: "/insights/monthly-spend", type: "bar", x: "month", y: "spend" },
  { n: 28, title: "Avg purchase value over time", path: "/insights/avg-purchase-value", type: "line", x: "day", y: "avg_value" },
  { n: 29, title: "Orders by supplier", path: "/insights/orders-by-supplier", type: "bar", x: "supplier", y: "orders" },
  { n: 30, title: "Top purchased products by units", path: "/insights/top-purchased-units", type: "hbar", x: "name", y: "units" },
  { n: 31, title: "Cumulative spend", path: "/insights/cumulative-spend", type: "area", x: "day", y: "cumulative" },
  // stock & product analytics
  { n: 32, title: "Stock quantity distribution", path: "/insights/stock-distribution", type: "bar", x: "bucket", y: "products" },
  { n: 33, title: "Lowest-stock products", path: "/insights/lowest-stock", type: "hbar", x: "name", y: "quantity" },
  { n: 34, title: "Avg sell price by category", path: "/insights/avg-price-by-category", type: "bar", x: "category", y: "avg_price" },
  { n: 35, title: "Avg cost by category", path: "/insights/avg-cost-by-category", type: "bar", x: "category", y: "avg_cost" },
  { n: 36, title: "Avg margin by category", path: "/insights/avg-margin-by-category", type: "bar", x: "category", y: "avg_margin" },
  { n: 37, title: "Potential revenue (if all stock sold)", path: "/insights/potential-revenue", type: "pie", x: "category", y: "potential_revenue" },
  { n: 38, title: "Potential profit by category", path: "/insights/potential-profit", type: "bar", x: "category", y: "potential_profit" },
  { n: 39, title: "Products by reorder level", path: "/insights/products-by-reorder", type: "bar", x: "reorder_level", y: "products" },
  { n: 40, title: "Sell price vs cost (per product)", path: "/insights/price-vs-cost", type: "scatterxy", x: "name", y: "cost_price", yx: "unit_price" },
];

function buildOption(cfg: Cfg, rows: any[]): any {
  if (cfg.type === "pie" || cfg.type === "doughnut") {
    return {
      tooltip: { trigger: "item" },
      legend: { type: "scroll", bottom: 0 },
      series: [{
        type: "pie",
        radius: cfg.type === "doughnut" ? ["40%", "70%"] : "65%",
        center: ["50%", "45%"],
        label: { show: false },
        labelLine: { show: false },
        data: rows.map((r) => ({ name: String(r[cfg.x]), value: Number(r[cfg.y!]) })),
      }],
    };
  }
  if (cfg.type === "scatterxy") {
    return {
      tooltip: {
        trigger: "item",
        formatter: (p: any) => `${p.data[2]}<br/>price: ${p.data[0]}<br/>cost: ${p.data[1]}`,
      },
      xAxis: { type: "value", name: "sell price" },
      yAxis: { type: "value", name: "cost" },
      series: [{
        type: "scatter",
        symbolSize: 8,
        data: rows.map((r) => [Number(r[cfg.yx!]), Number(r[cfg.y!]), String(r[cfg.x])]),
      }],
      grid: { left: 60, right: 30, top: 30, bottom: 40 },
    };
  }
  const isH = cfg.type === "hbar";
  const labels = rows.map((r) => String(r[cfg.x]));
  const values = rows.map((r) => Number(r[cfg.y!]));
  return {
    tooltip: { trigger: "axis" },
    xAxis: isH ? { type: "value" } : { type: "category", data: labels },
    yAxis: isH ? { type: "category", data: isH ? [...labels].reverse() : labels } : { type: "value" },
    series: [{
      type: cfg.type === "line" || cfg.type === "area" ? "line" : "bar",
      smooth: cfg.type === "line" || cfg.type === "area",
      areaStyle: cfg.type === "area" ? {} : undefined,
      data: isH ? [...values].reverse() : values,
    }],
    grid: { left: isH ? 130 : 65, right: 20, top: 20, bottom: 40 },
  };
}

function InsightCard({ cfg, days }: { cfg: Cfg; days: number }) {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => {
    api(`${cfg.path}?days=${days}`).then(setRows).catch(() => setRows([]));
  }, [days]);

  return (
    <div className="panel">
      <h3>{cfg.n}. {cfg.title}</h3>
      {rows.length > 0
        ? <Chart option={buildOption(cfg, rows)} height={300} />
        : <div style={{ color: "#9ca3af", padding: 20 }}>No data.</div>}
    </div>
  );
}

export default function Insights({ days }: { days: number }) {
  return (
    <div>
      <h2>Insights</h2>
      <p style={{ color: "#6b7280", marginTop: -8 }}>21 deeper analytics charts (numbers 20–40).</p>
      <div className="panel-grid">
        {CHARTS.map((cfg) => <InsightCard key={cfg.n} cfg={cfg} days={days} />)}
      </div>
    </div>
  );
}
