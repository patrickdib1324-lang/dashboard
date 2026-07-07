// Single place that talks to the Java backend.
const BASE = import.meta.env.VITE_API_URL ?? "http://localhost:4000/api";

export async function api<T = any>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`API ${path} failed: ${res.status}`);
  return res.json();
}

// POST a raw SQL query to the backend and get { columns, rows } back (or { error }).
export async function runQuery(sql: string): Promise<any> {
  const res = await fetch(`${BASE}/query`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sql }),
  });
  return res.json();
}

// Visual Builder: build an aggregation from dropdown selections (no SQL).
export async function buildQuery(spec: Record<string, any>): Promise<any> {
  const res = await fetch(`${BASE}/build`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(spec),
  });
  return res.json();
}

// ---- Explorer over a USER-SUPPLIED database connection ----
import type { Conn } from "../lib/connection";
import { getConnection } from "../lib/connection";

async function explorerPost(path: string, body: Record<string, any>): Promise<any> {
  const res = await fetch(`${BASE}/explorer/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

// Merge a connection into a request body: an explicit one (e.g. a chart's saved
// connection) if given, otherwise the browser's currently-active connection.
function withConn(extra: Record<string, any> = {}, conn?: Conn | null): Record<string, any> {
  const c = conn ?? getConnection();
  return { type: c?.type, host: c?.host, port: c?.port, user: c?.user, password: c?.password, ...extra };
}

// Test a connection + list its databases (used by the Connect screen — pass the entered conn).
export async function explorerDatabases(conn: Conn): Promise<any> {
  return explorerPost("databases", { ...conn });
}

export async function explorerTables(db: string): Promise<any> {
  return explorerPost("tables", withConn({ db }));
}
export async function explorerColumns(db: string, table: string): Promise<any> {
  return explorerPost("columns", withConn({ db, table }));
}
export async function explorerBuild(spec: Record<string, any>, conn?: Conn | null): Promise<any> {
  return explorerPost("build", withConn(spec, conn));
}
export async function explorerQuery(db: string, sql: string, conn?: Conn | null): Promise<any> {
  return explorerPost("query", withConn({ db, sql }, conn));
}

// ---- Auth: signup / login / session ----
export async function authSignup(username: string, email: string, password: string): Promise<any> {
  const res = await fetch(`${BASE}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, email, password }),
  });
  return res.json();
}

export async function authLogin(username: string, password: string): Promise<any> {
  const res = await fetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  return res.json();
}

export async function authMe(token: string): Promise<any> {
  const res = await fetch(`${BASE}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.json();
}

// ---- Server-side dashboards (stored in the DB, shared with the admin) ----
function authHeaders(token: string | null): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }
               : { "Content-Type": "application/json" };
}

export async function dashboardsList(token: string | null): Promise<any> {
  const res = await fetch(`${BASE}/dashboards`, { headers: authHeaders(token) });
  return res.json();
}
export async function dashboardCreate(token: string | null, name: string, charts: any[]): Promise<any> {
  const res = await fetch(`${BASE}/dashboards`, {
    method: "POST", headers: authHeaders(token), body: JSON.stringify({ name, charts }),
  });
  return res.json();
}
export async function dashboardUpdate(token: string | null, id: number, name: string, charts: any[]): Promise<any> {
  const res = await fetch(`${BASE}/dashboards/${id}`, {
    method: "PUT", headers: authHeaders(token), body: JSON.stringify({ name, charts }),
  });
  return res.json();
}
export async function dashboardDelete(token: string | null, id: number): Promise<any> {
  const res = await fetch(`${BASE}/dashboards/${id}`, { method: "DELETE", headers: authHeaders(token) });
  return res.json();
}
// Clear all dashboards: a normal user clears their own, an admin clears everyone's.
export async function dashboardsClearAll(token: string | null): Promise<any> {
  const res = await fetch(`${BASE}/dashboards`, { method: "DELETE", headers: authHeaders(token) });
  return res.json();
}

// ---- Admin: user management ----
export async function adminListUsers(token: string | null): Promise<any> {
  const res = await fetch(`${BASE}/admin/users`, { headers: authHeaders(token) });
  return res.json();
}
export async function adminSetAccess(token: string | null, username: string, role: string, permission: string): Promise<any> {
  const res = await fetch(`${BASE}/admin/users/${encodeURIComponent(username)}`, {
    method: "PUT", headers: authHeaders(token), body: JSON.stringify({ role, permission }),
  });
  return res.json();
}
// Approve or reject a pending account (status = "approved" | "rejected"). Emails the user.
export async function adminSetStatus(token: string | null, username: string, status: string): Promise<any> {
  const res = await fetch(`${BASE}/admin/users/${encodeURIComponent(username)}/status`, {
    method: "PUT", headers: authHeaders(token), body: JSON.stringify({ status }),
  });
  return res.json();
}
