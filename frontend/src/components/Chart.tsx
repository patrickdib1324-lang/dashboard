import { useState, useEffect } from "react";
import ReactECharts from "echarts-for-react";
import * as echarts from "echarts";
import type { EChartsOption } from "echarts";
import lebanonGeo from "../lib/lebanon.geo.json";
import lebanonDistrictsGeo from "../lib/lebanon-districts.geo.json";
import lebanonTownsGeo from "../lib/lebanon-towns.geo.json";
import { GOV_DISTRICTS, DISTRICT_TOWNS, isGovernorate, isDistrict } from "../lib/lebanon";

// Register the Lebanon governorates map once (top level of the drill-down).
echarts.registerMap("Lebanon", lebanonGeo as any);

// Register (once) a map holding just one governorate's districts, for the 2nd drill level.
const govMapRegistered = new Set<string>();
function ensureGovMap(gov: string): string {
  const id = "Leb-gov-" + gov;
  if (!govMapRegistered.has(id)) {
    const names = GOV_DISTRICTS[gov] || [];
    const features = (lebanonDistrictsGeo as any).features.filter((f: any) => names.includes(f.properties.name));
    echarts.registerMap(id, { type: "FeatureCollection", features } as any);
    govMapRegistered.add(id);
  }
  return id;
}

// Register (once) a map holding just one district's towns/municipalities, for the 3rd drill level.
const distMapRegistered = new Set<string>();
function ensureDistrictMap(district: string): string {
  const id = "Leb-dist-" + district;
  if (!distMapRegistered.has(id)) {
    const features = (lebanonTownsGeo as any).features.filter((f: any) => f.properties.district === district);
    echarts.registerMap(id, { type: "FeatureCollection", features } as any);
    distMapRegistered.add(id);
  }
  return id;
}

/**
 * Thin wrapper around ECharts. This is the heart of the "customizable" part:
 * any panel just hands an ECharts option object, so you are NOT limited to a
 * fixed set of panel types like Grafana/Kibana.
 *
 * applyInteractive() does two things:
 *  1. Dark theme — light text + faint grid lines so charts read on dark panels.
 *  2. Interactivity — hover tooltips, mouse-wheel + box zoom, brush-select, and a
 *     toolbox (zoom / select / reset / save image). Zoom & brush are only added to
 *     cartesian charts (bar/line/scatter…), never to pie/gauge/radar which don't
 *     have x/y axes.
 */
const AXIS = {
  axisLabel: { color: "#9fb0c9" },
  axisLine: { lineStyle: { color: "#26344f" } },
  splitLine: { lineStyle: { color: "#16203a" } },
};

// Distinct HUES first (blue, orange, green, red, purple, yellow, cyan, pink, teal,
// gray, violet) so a 10-slice pie never repeats a colour family; lighter variants
// only appear after position 11. Avoids the "several greens that look the same" issue.
const PALETTE = [
  "#3b82f6", // blue
  "#f97316", // orange
  "#22c55e", // green
  "#ef4444", // red
  "#a855f7", // purple
  "#eab308", // yellow
  "#06b6d4", // cyan
  "#ec4899", // pink
  "#14b8a6", // teal
  "#94a3b8", // gray
  "#8b5cf6", // violet
  "#93c5fd", // light blue
  "#fdba74", // light orange
  "#86efac", // light green
  "#fca5a5", // light red
  "#d8b4fe", // light purple
];

// Produce n visually-distinct colours: the curated palette first, then evenly-spaced
// hues (golden-angle) so even charts with many categories never repeat a colour.
function distinctColors(n: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    if (i < PALETTE.length) out.push(PALETTE[i]);
    else {
      const hue = Math.round((i * 137.508) % 360);
      const light = 55 + ((i % 3) * 8); // vary lightness a little for extra separation
      out.push(`hsl(${hue}, 68%, ${light}%)`);
    }
  }
  return out;
}

function applyInteractive(option: any, interactive: boolean): any {
  const o: any = {
    backgroundColor: "transparent",
    ...option,
    textStyle: { color: "#cbd5e1", ...(option.textStyle || {}) },
  };

  // ---- distinct colors: enough for every category so none repeat ----
  if (!o.color) {
    const maxItems = Array.isArray(o.series)
      ? Math.max(0, ...o.series.map((s: any) => (Array.isArray(s.data) ? s.data.length : 0)))
      : 0;
    o.color = distinctColors(Math.max(PALETTE.length, maxItems));
  }

  // ---- dark axes ----
  const axis = (ax: any) => (Array.isArray(ax) ? ax.map((a) => ({ ...AXIS, ...a })) : { ...AXIS, ...ax });
  if (o.xAxis) o.xAxis = axis(o.xAxis);
  if (o.yAxis) o.yAxis = axis(o.yAxis);
  if (o.radiusAxis) o.radiusAxis = { ...AXIS, ...o.radiusAxis };
  if (o.angleAxis) o.angleAxis = { ...AXIS, ...o.angleAxis };
  if (o.legend) o.legend = { textStyle: { color: "#9fb0c9" }, ...o.legend };

  const cartesian = !!(o.xAxis && o.yAxis);

  // ---- tooltip (show values on hover) ----
  if (!o.tooltip) o.tooltip = { trigger: cartesian ? "axis" : "item" };

  // ---- toolbox + zoom + brush: ONLY in the expanded (interactive) view ----
  if (interactive) {
    o.toolbox = o.toolbox || {
      right: 10, top: 2,
      iconStyle: { borderColor: "#9fb0c9" },
      emphasis: { iconStyle: { borderColor: "#3b82f6" } },
      feature: cartesian
        ? { dataZoom: { yAxisIndex: "none" }, brush: {}, restore: {}, saveAsImage: {} }
        : { restore: {}, saveAsImage: {} },
    };
    if (cartesian) {
      // inside = mouse-wheel zoom + a draggable slider (pick a time/range window)
      o.dataZoom = o.dataZoom || [
        { type: "inside" },
        {
          type: "slider", bottom: 8, height: 20,
          borderColor: "#26344f", fillerColor: "rgba(59,130,246,0.22)",
          handleStyle: { color: "#3b82f6" }, moveHandleStyle: { color: "#3b82f6" },
          textStyle: { color: "#9fb0c9" },
        },
      ];
      // leave room at the bottom for the slider
      o.grid = { ...(o.grid || {}), bottom: 80 };
      // drag a box to select points/bars
      o.brush = o.brush || {
        toolbox: ["rect", "polygon", "keep", "clear"],
        xAxisIndex: 0,
        brushStyle: { borderColor: "#3b82f6", color: "rgba(59,130,246,0.15)" },
      };
    }
  }

  // ---- per-series detail + interactivity ----
  const _x = Array.isArray(o.xAxis) ? o.xAxis[0] : o.xAxis;
  const _y = Array.isArray(o.yAxis) ? o.yAxis[0] : o.yAxis;
  const horizontalBar = _x?.type === "value" && _y?.type === "category";
  const singleSeries = Array.isArray(o.series) && o.series.length === 1;

  if (Array.isArray(o.series)) {
    o.series = o.series.map((s: any) => {
      const t = s.type;
      if (t === "pie") {
        // show name + % on each slice; pop it out + enlarge label on hover/click
        return {
          ...s,
          selectedMode: s.selectedMode ?? "single",
          selectedOffset: 10,
          label: { show: true, color: "#cbd5e1", fontSize: 12, formatter: "{b}: {d}%" },
          labelLine: { show: true, lineStyle: { color: "#26344f" } },
          emphasis: {
            ...(s.emphasis || {}),
            scaleSize: 10,
            label: { show: true, fontSize: 15, fontWeight: "bold", color: "#e6ebf5", formatter: "{b}\n{c} ({d}%)" },
          },
        };
      }
      if (t === "funnel") {
        return {
          ...s,
          label: { show: true, color: "#e6ebf5", formatter: "{b}: {c}" },
          emphasis: { ...(s.emphasis || {}), label: { show: true, fontWeight: "bold", formatter: "{b}: {c}" } },
        };
      }
      if (t === "bar") {
        // value on each bar; when it's the only series, colour each bar differently
        return {
          ...s,
          colorBy: singleSeries ? "data" : "series",
          label: { show: true, position: horizontalBar ? "right" : "top", color: "#9fb0c9", fontSize: 11, formatter: "{c}" },
          emphasis: { focus: "series", ...(s.emphasis || {}) },
        };
      }
      // line / scatter → highlight the whole series on hover (no static labels — would clutter)
      return { ...s, emphasis: { focus: "series", ...(s.emphasis || {}) } };
    });
  }

  return o;
}

export type MapDrill = { level: "gov" | "district" | "town"; region: string | null; names: string[] };

export default function Chart({
  option, height = 320, onClick, onDataZoom, onLegendSelect, interactive = false, onMapDrill,
}: {
  option: EChartsOption; height?: number;
  onClick?: (params: any) => void; onDataZoom?: (params: any) => void;
  onLegendSelect?: (params: any) => void; interactive?: boolean;
  onMapDrill?: (d: MapDrill) => void;
}) {
  // Lebanon map drill: governorate -> its districts -> that district's towns.
  const [drillGov, setDrillGov] = useState<string | null>(null);
  const [drillDist, setDrillDist] = useState<string | null>(null);

  // Tell the parent which level/region is showing, so a Details table can follow the drill.
  useEffect(() => {
    if (!onMapDrill) return;
    if (drillDist) onMapDrill({ level: "town", region: drillDist, names: DISTRICT_TOWNS[drillDist] || [] });
    else if (drillGov) onMapDrill({ level: "district", region: drillGov, names: GOV_DISTRICTS[drillGov] || [] });
    else onMapDrill({ level: "gov", region: null, names: Object.keys(GOV_DISTRICTS) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillGov, drillDist]);
  const opt: any = applyInteractive(option, interactive);
  const mapSeries = Array.isArray(opt.series) && opt.series[0]?.type === "map" ? opt.series[0] : null;
  const isLebMap = mapSeries && mapSeries.map === "Lebanon";

  // Swap in the deepest drilled map: town level > district level > governorates.
  if (isLebMap && drillDist) {
    const id = ensureDistrictMap(drillDist);
    opt.series = opt.series.map((s: any) => (s.type === "map" ? { ...s, map: id } : s));
  } else if (isLebMap && drillGov) {
    const id = ensureGovMap(drillGov);
    opt.series = opt.series.map((s: any) => (s.type === "map" ? { ...s, map: id } : s));
  }

  // Rescale the colour legend to the level being viewed, so villages/districts
  // don't all look dark next to a governorate's much larger rolled-up total.
  if (isLebMap && opt.visualMap && Array.isArray(mapSeries?.data)) {
    const names = drillDist
      ? DISTRICT_TOWNS[drillDist] || []
      : drillGov
      ? GOV_DISTRICTS[drillGov] || []
      : Object.keys(GOV_DISTRICTS);
    const set = new Set(names);
    const vals = mapSeries.data
      .filter((d: any) => set.has(d.name))
      .map((d: any) => Number(d.value))
      .filter((n: number) => !isNaN(n));
    if (vals.length) {
      const vm = Array.isArray(opt.visualMap) ? opt.visualMap[0] : opt.visualMap;
      const rescaled = { ...vm, min: 0, max: Math.max(...vals) };
      opt.visualMap = Array.isArray(opt.visualMap) ? [rescaled] : rescaled;
    }
  }

  const events: Record<string, (p: any) => void> = {};
  if (onDataZoom) events.datazoom = onDataZoom;
  if (onLegendSelect) events.legendselectchanged = onLegendSelect;
  events.click = (p: any) => {
    if (isLebMap && p?.name) {
      // level 0 -> 1: click a governorate to see its districts
      if (!drillGov && isGovernorate(p.name)) { setDrillGov(p.name); return; }
      // level 1 -> 2: click a district to see its towns/municipalities
      if (drillGov && !drillDist && isDistrict(p.name)) { setDrillDist(p.name); return; }
    }
    onClick?.(p);
  };

  return (
    <div style={{ position: "relative" }}>
      {isLebMap && (drillGov || drillDist) && (
        <button onClick={() => (drillDist ? setDrillDist(null) : setDrillGov(null))}
          style={{ position: "absolute", top: 6, left: 6, zIndex: 5, background: "#111726",
            color: "#3b82f6", border: "1px solid #1e2940", borderRadius: 8, padding: "5px 12px",
            cursor: "pointer", fontWeight: 700, fontSize: 12 }}>
          {drillDist ? `← ${drillGov} (districts)` : "← All Lebanon"}
        </button>
      )}
      {isLebMap && (
        <div style={{ position: "absolute", top: 8, left: drillGov || drillDist ? undefined : 8,
          right: drillGov || drillDist ? 8 : undefined, zIndex: 5, color: "#7d8aa5", fontSize: 11 }}>
          {drillDist
            ? `${drillDist} — towns`
            : drillGov
            ? `${drillGov} — click a district for its towns`
            : "Click a governorate to see its districts"}
        </div>
      )}
      <ReactECharts
        option={opt}
        // Lebanon map renders big by default (many small areas) so every region is
        // readable without opening Expand; drilled town view gets even more room.
        style={{ height: isLebMap ? Math.max(height, drillDist ? 640 : 560) : height, width: "100%" }}
        notMerge={!interactive}
        lazyUpdate
        onEvents={events}
      />
    </div>
  );
}
