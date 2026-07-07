// Chart definitions + option builder shared by the Builder and the saved-query
// Dashboard. The Builder always produces a single label column + single numeric
// "value" column (rows look like { label, value }), so every option here is built
// from that shape.

export const CHART_TYPES = [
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
  { id: "map", label: "🗺️ Lebanon map" },
] as const;

export type ChartId = (typeof CHART_TYPES)[number]["id"];

import { groupTop, GROUPABLE, OTHERS_LABEL, TOP_N } from "./grouping";
import { rollUpLebanon } from "./lebanon";

/** Builds the ECharts option for the selected chart type from { label, value } rows.
 *  For share charts (pie/doughnut/…), keeps the top 10 and rolls the rest into "Others"
 *  (unless `group` is false — used when drilling into the Others breakdown). */
export function buildBuilderOption(type: ChartId, rows: any[], group = true): any {
  if (group && GROUPABLE.has(type)) {
    rows = groupTop(
      rows.map((r) => ({ label: r.label, value: Number(r.value) })),
      TOP_N,
      (sum) => ({ label: OTHERS_LABEL, value: sum })
    ).items;
  }
  const labels = rows.map((r) => String(r.label));
  const values = rows.map((r) => Number(r.value));
  const pieData = rows.map((r) => ({ name: String(r.label), value: Number(r.value) }));

  if (type === "pie" || type === "doughnut") {
    return {
      tooltip: { trigger: "item" },
      legend: { type: "scroll", bottom: 0 },
      series: [{
        type: "pie",
        radius: type === "doughnut" ? ["40%", "70%"] : "65%",
        center: ["50%", "45%"],
        label: { show: false },
        labelLine: { show: false },
        data: pieData,
      }],
    };
  }

  if (type === "funnel") {
    return { tooltip: { trigger: "item" }, series: [{ type: "funnel", data: pieData }] };
  }

  if (type === "scatter") {
    return {
      tooltip: { trigger: "axis" },
      xAxis: { type: "category", data: labels },
      yAxis: { type: "value" },
      series: [{ type: "scatter", data: values }],
      grid: { left: 70, right: 20, top: 20, bottom: 50 },
    };
  }

  // Rose / nightingale pie — slice radius scales with value
  if (type === "rose") {
    return {
      tooltip: { trigger: "item" },
      legend: { type: "scroll", bottom: 0 },
      series: [{
        type: "pie", roseType: "area", radius: ["15%", "75%"], center: ["50%", "45%"],
        label: { show: false }, labelLine: { show: false }, data: pieData,
      }],
    };
  }

  // Radar — one axis per row
  if (type === "radar") {
    const maxVal = Math.max(...values, 1);
    return {
      tooltip: {},
      radar: { indicator: labels.map((name) => ({ name, max: maxVal })) },
      series: [{ type: "radar", data: [{ value: values, name: "value" }] }],
    };
  }

  // Gauge — shows the first value
  if (type === "gauge") {
    const val = values[0] ?? 0;
    const max = Math.max(...values, val, 1);
    return {
      tooltip: { formatter: "{b}: {c}" },
      series: [{ type: "gauge", max, progress: { show: true }, data: [{ value: val, name: String(labels[0] ?? "value") }] }],
    };
  }

  // Treemap / Sunburst — size by value
  if (type === "treemap" || type === "sunburst") {
    return {
      tooltip: { trigger: "item" },
      series: [{ type, data: pieData, radius: type === "sunburst" ? [0, "85%"] : undefined }],
    };
  }

  // Heatmap — rows × single value column, colour = value
  if (type === "heatmap") {
    const data = rows.map((_, y) => [0, y, values[y]]);
    const max = Math.max(...values, 1);
    return {
      tooltip: { position: "top" },
      grid: { left: 130, right: 20, top: 20, bottom: 60 },
      xAxis: { type: "category", data: ["value"] },
      yAxis: { type: "category", data: labels },
      visualMap: { min: 0, max, calculable: true, orient: "horizontal", left: "center", bottom: 0 },
      series: [{ type: "heatmap", data, label: { show: false } }],
    };
  }

  // Polar bar — bars wrapped around a circle
  if (type === "polar") {
    return {
      tooltip: {},
      polar: { radius: [30, "75%"] },
      angleAxis: { type: "category", data: labels },
      radiusAxis: {},
      series: [{ type: "bar", coordinateSystem: "polar", data: values }],
    };
  }

  // Lebanon map — colour each region by its value (label must be a region name).
  // Roll child values up so a district/governorate colors when anything inside it has data.
  if (type === "map") {
    const mapData = rollUpLebanon(pieData);
    const max = Math.max(...mapData.map((d) => d.value), 1);
    return {
      tooltip: { trigger: "item", formatter: (p: any) => `${p.name}: ${p.value == null || isNaN(p.value) ? "no data" : Number(p.value).toLocaleString()}` },
      visualMap: {
        min: 0, max, left: 10, bottom: 20, calculable: true,
        inRange: { color: ["#16233c", "#2563eb", "#60a5fa"] }, textStyle: { color: "#9fb0c9" },
      },
      series: [{
        type: "map", map: "Lebanon", roam: true,
        itemStyle: { borderColor: "#26344f", areaColor: "#0d1320" },
        emphasis: { label: { show: true, color: "#fff", fontWeight: "bold" }, itemStyle: { areaColor: "#1d4ed8" } },
        // Show the name + value on every coloured area (villages included); the map
        // renders big by default so they stay readable.
        label: {
          show: true, color: "#e6ebf5", fontSize: 11, fontWeight: 600,
          formatter: (p: any) => (p.value == null || isNaN(p.value)) ? "" : `${p.name}\n${Number(p.value).toLocaleString()}`,
        },
        data: mapData,
      }],
    };
  }

  // bar / hbar / line / area / stacked / hstacked / step
  const isH = type === "hbar" || type === "hstacked";
  const isStack = type === "stacked" || type === "hstacked";
  const isLine = type === "line" || type === "area" || type === "step";
  return {
    tooltip: { trigger: "axis" },
    xAxis: isH ? { type: "value" } : { type: "category", data: labels },
    yAxis: isH ? { type: "category", data: labels } : { type: "value" },
    series: [{
      name: "value",
      type: isLine ? "line" : "bar",
      smooth: type === "line" || type === "area",
      step: type === "step" ? "middle" : undefined,
      areaStyle: type === "area" ? {} : undefined,
      stack: isStack ? "total" : undefined,
      data: values,
    }],
    grid: { left: isH ? 130 : 70, right: 20, top: 20, bottom: 50 },
  };
}
