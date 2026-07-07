// The database connection the user is working with (their own server).
// Stored in the browser and sent with every explore/query request.
export type DbType = "postgres" | "mysql" | "mariadb" | "sqlserver";
export type Conn = { type: DbType; host: string; port: string; user: string; password: string };

// Label + default port for each supported database type (shown on the Connect screen).
export const DB_TYPES: { id: DbType; label: string; port: string }[] = [
  { id: "postgres", label: "PostgreSQL", port: "5432" },
  { id: "mysql", label: "MySQL", port: "3306" },
  { id: "mariadb", label: "MariaDB", port: "3306" },
  { id: "sqlserver", label: "SQL Server", port: "1433" },
];

const KEY = "bi-platform.connection.v1";

export function getConnection(): Conn | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Conn) : null;
  } catch {
    return null;
  }
}
export function setConnection(c: Conn) {
  localStorage.setItem(KEY, JSON.stringify(c));
}
export function clearConnection() {
  localStorage.removeItem(KEY);
}
