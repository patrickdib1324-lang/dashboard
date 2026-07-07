// Chart building for arbitrary SQL results (Query page + SQL charts on a Dashboard).
// A SQL result has many columns; the first non-numeric column is the label, and
// every numeric column becomes a plotted series.
import type { ChartId } from "./builderChart";
import { GROUPABLE, OTHERS_LABEL, TOP_N } from "./grouping";
import { rollUpLebanon } from "./lebanon";

// Find the first column that looks like a date/timestamp (e.g. "2026-03-02T22:46:...").
// Used to auto-apply the global date range to SQL charts.
export function detectTimeColumn(columns: string[], rows: any[]): string | null {
  if (!rows.length) return null;
  for (const c of columns) {
    const v = rows.find((r) => r[c] != null)?.[c];
    if (v instanceof Date) return c;
    if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2})?/.test(v)) return c;
  }
  return null;
}

export function queryChartInfo(columns: string[], rows: any[]) {
  const isNum = (k: string) =>
    rows.length > 0 && rows.every((r) => r[k] !== null && r[k] !== "" && !isNaN(Number(r[k])));
  const labelKey = columns.find((c) => !isNum(c)) ?? columns[0];
  const numericKeys = columns.filter((c) => c !== labelKey && isNum(c));
  const canChart = rows.length > 0 && numericKeys.length > 0;
  return { labelKey, numericKeys, canChart };
}

export function buildQueryOption(type: ChartId, columns: string[], rows: any[], group = true): any {
  const { labelKey, numericKeys } = queryChartInfo(columns, rows);

  // Categorical/share charts: keep the top 10 categories, roll the rest into one
  // "Others" row (summing every numeric column so each series still has a value).
  if (group && GROUPABLE.has(type) && numericKeys.length > 0 && rows.length > TOP_N + 1) {
    const k0 = numericKeys[0];
    const sorted = [...rows].sort((a, b) => Number(b[k0]) - Number(a[k0]));
    const others: any = { [labelKey]: OTHERS_LABEL };
    numericKeys.forEach((k) => (others[k] = sorted.slice(TOP_N).reduce((s, r) => s + (Number(r[k]) || 0), 0)));
    rows = [...sorted.slice(0, TOP_N), others];
  }

  const labels = rows.map((r) => String(r[labelKey]));
  const groupedPie = () => rows.map((r) => ({ name: String(r[labelKey]), value: Number(r[numericKeys[0]]) }));

  if (type === "pie" || type === "doughnut") {
    return {
      tooltip: { trigger: "item" },
      legend: { type: "scroll", bottom: 0 },
      series: [{
        type: "pie",
        radius: type === "doughnut" ? ["40%", "70%"] : "65%",
        center: ["50%", "45%"],
        label: { show: false }, labelLine: { show: false },
        data: groupedPie(),
      }],
    };
  }

  if (type === "funnel") {
    return {
      tooltip: { trigger: "item" },
      series: [{ type: "funnel", data: groupedPie() }],
    };
  }

  if (type === "scatter") {
    return {
      tooltip: { trigger: "axis" },
      legend: { type: "scroll", bottom: 0 },
      xAxis: { type: "category", data: labels },
      yAxis: { type: "value" },
      series: numericKeys.map((k) => ({ name: k, type: "scatter", data: rows.map((r) => Number(r[k])) })),
    };
  }

  if (type === "rose") {
    return {
      tooltip: { trigger: "item" },
      legend: { type: "scroll", bottom: 0 },
      series: [{
        type: "pie", roseType: "area", radius: ["15%", "75%"], center: ["50%", "45%"], label: { show: false }, labelLine: { show: false },
        data: groupedPie(),
      }],
    };
  }

  if (type === "radar") {
    const maxVal = Math.max(...rows.flatMap((r) => numericKeys.map((k) => Number(r[k]))), 1);
    return {
      tooltip: {},
      legend: { type: "scroll", bottom: 0 },
      radar: { indicator: labels.map((name) => ({ name, max: maxVal })) },
      series: [{ type: "radar", data: numericKeys.map((k) => ({ name: k, value: rows.map((r) => Number(r[k])) })) }],
    };
  }

  if (type === "gauge") {
    const k = numericKeys[0];
    const val = Number(rows[0]?.[k] ?? 0);
    const max = Math.max(...rows.map((r) => Number(r[k])), val, 1);
    return {
      tooltip: { formatter: "{b}: {c}" },
      series: [{ type: "gauge", max, progress: { show: true }, data: [{ value: val, name: String(rows[0]?.[labelKey] ?? k) }] }],
    };
  }

  if (type === "treemap" || type === "sunburst") {
    return { tooltip: { trigger: "item" }, series: [{ type, data: groupedPie(), radius: type === "sunburst" ? [0, "85%"] : undefined }] };
  }

  if (type === "heatmap") {
    const data: any[] = [];
    rows.forEach((r, y) => numericKeys.forEach((k, x) => data.push([x, y, Number(r[k])])));
    const max = Math.max(...data.map((d) => d[2]), 1);
    return {
      tooltip: { position: "top" },
      grid: { left: 130, right: 20, top: 20, bottom: 60 },
      xAxis: { type: "category", data: numericKeys },
      yAxis: { type: "category", data: labels },
      visualMap: { min: 0, max, calculable: true, orient: "horizontal", left: "center", bottom: 0 },
      series: [{ type: "heatmap", data, label: { show: false } }],
    };
  }

  if (type === "polar") {
    const gp = groupedPie();
    return {
      tooltip: {},
      polar: { radius: [30, "75%"] },
      angleAxis: { type: "category", data: gp.map((d) => d.name) },
      radiusAxis: {},
      series: [{ type: "bar", coordinateSystem: "polar", data: gp.map((d) => d.value) }],
    };
  }

  // Lebanon map — first non-numeric column = region name, first numeric = value.
  // Put EVERY row in the data (governorates, districts AND villages can all be
  // present at once); as you drill, whichever names match the shown level light up.
  if (type === "map") {
    const k = numericKeys[0];
    // roll child values up so a district/governorate colors when anything inside it has data
    const data = rollUpLebanon(rows.map((r) => ({ name: String(r[labelKey]), value: Number(r[k]) })));
    const max = Math.max(...data.map((d) => d.value), 1);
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
        data,
      }],
    };
  }

  // bar / hbar / line / area / stacked / hstacked / step → one series per numeric column
  const isH = type === "hbar" || type === "hstacked";
  const isStack = type === "stacked" || type === "hstacked";
  const isLine = type === "line" || type === "area" || type === "step";
  const series = numericKeys.map((k) => ({
    name: k,
    type: isLine ? "line" : "bar",
    smooth: type === "line" || type === "area",
    step: type === "step" ? "middle" : undefined,
    areaStyle: type === "area" ? {} : undefined,
    stack: isStack ? "total" : undefined,
    data: rows.map((r) => Number(r[k])),
  }));

  return {
    tooltip: { trigger: "axis" },
    legend: { type: "scroll", bottom: 0 },
    xAxis: isH ? { type: "value" } : { type: "category", data: labels },
    yAxis: isH ? { type: "category", data: labels } : { type: "value" },
    series,
    grid: { left: isH ? 130 : 70, right: 20, top: 20, bottom: 50 },
  };
}
