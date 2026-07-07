// Dashboard types. Dashboards are now stored in the DATABASE (via the API in
// api/client.ts) so the admin can see everyone's — not in localStorage anymore.
import type { ChartId } from "./builderChart";
import type { Conn } from "./connection";

export type ChartSpec = {
  db: string;
  table: string;
  dimension: string;
  grain: string;
  aggregation: string;
  measure: string | null;
  useDateFilter: boolean;
  timeColumn: string | null;
  havingOp: string | null;
  havingValue: number | null;
  limit: number;
};

// A chart is either built from Explore ("build") or a hand-written SQL query ("sql").
export type DashChart = {
  id: string;
  title: string;
  chartType: ChartId;
  kind?: "build" | "sql";
  spec?: ChartSpec;
  sql?: string;
  db?: string;
  timeColumn?: string | null;
  // The connection this chart was built against, so it always queries the ORIGINAL
  // database/server no matter who opens the dashboard (e.g. the admin). Older charts
  // without this fall back to the viewer's current connection.
  conn?: Conn;
};

export type Dashboard = {
  id: number;           // database id
  owner: string;        // who created it
  name: string;
  charts: DashChart[];
  createdAt?: string;
};

/** Fresh id for a chart being added to a working dashboard. */
export function newChartId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : String(Date.now()) + Math.random().toString(36).slice(2);
}
