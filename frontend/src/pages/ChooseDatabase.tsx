import { useState } from "react";
import { explorerDatabases } from "../api/client";
import { Conn, DbType, DB_TYPES, getConnection, setConnection } from "../lib/connection";

// Blue & black theme — matched to the login page.
const C = {
  black: "#0a0e1a", panel: "#111726", blue: "#2563eb", blueLight: "#3b82f6",
  blueGlow: "#1d4ed8", text: "#e6ebf5", muted: "#7d8aa5", border: "#1e2940", red: "#ef4444",
};

export default function ChooseDatabase({
  username, onPick, onLogout,
}: { username: string; onPick: (db: string) => void; onLogout: () => void }) {
  const saved = getConnection();
  const [type, setType] = useState<DbType>(saved?.type ?? "postgres");
  const [host, setHost] = useState(saved?.host ?? "localhost");
  const [port, setPort] = useState(saved?.port ?? "5432");
  const [user, setUser] = useState(saved?.user ?? "postgres");
  const [password, setPassword] = useState(saved?.password ?? "");
  const [databases, setDatabases] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // When the DB type changes, snap the port to that engine's default (unless the user typed a custom one).
  function changeType(next: DbType) {
    const knownPorts = DB_TYPES.map((t) => t.port);
    if (port.trim() === "" || knownPorts.includes(port.trim())) {
      setPort(DB_TYPES.find((t) => t.id === next)!.port);
    }
    setType(next);
  }

  async function connect(e?: React.FormEvent) {
    e?.preventDefault();
    setError(""); setLoading(true); setDatabases(null);
    const conn: Conn = { type, host: host.trim(), port: port.trim(), user: user.trim(), password };
    try {
      const res = await explorerDatabases(conn);
      if (res.error) { setError(res.error); return; }
      setConnection(conn);           // remember it for all future requests
      setDatabases(res.databases ?? []);
    } catch (err: any) {
      setError(err.message ?? "Could not reach the backend on :4000.");
    } finally {
      setLoading(false);
    }
  }

  const label: React.CSSProperties = { fontSize: 12, color: C.muted, marginBottom: 6 };
  const input: React.CSSProperties = {
    width: "100%", background: C.black, color: C.text, border: `1px solid ${C.border}`,
    borderRadius: 10, padding: 11, marginBottom: 14, outline: "none", fontSize: 15,
  };

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 1000, overflowY: "auto",
      background: `radial-gradient(circle at 30% 20%, #10203f, ${C.black})`,
      color: C.text, fontFamily: "'Segoe UI', system-ui, sans-serif", padding: "40px 20px",
    }}>
      <div style={{ maxWidth: 760, margin: "0 auto" }}>
        {/* header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ fontSize: 34 }}>📊</div>
            <div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>BI<span style={{ color: C.blueLight }}>Platform</span></div>
              <div style={{ color: C.muted, fontSize: 13 }}>Signed in as <b style={{ color: C.text }}>{username}</b></div>
            </div>
          </div>
          <button onClick={onLogout} style={{ background: "transparent", color: C.muted, border: `1px solid ${C.border}`, borderRadius: 10, padding: "9px 16px", cursor: "pointer", fontWeight: 600 }}>Log out</button>
        </div>

        {/* connection form */}
        <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 16, padding: 26, marginBottom: 22 }}>
          <h2 style={{ margin: "0 0 4px", fontSize: 22 }}>Connect to your database</h2>
          <p style={{ color: C.muted, marginTop: 0, marginBottom: 18, fontSize: 14 }}>
            Pick your database type and enter the server details. The app connects to any database it can reach over the network.
          </p>
          <form onSubmit={connect}>
            <div><div style={label}>Database type</div>
              <select style={{ ...input, cursor: "pointer" }} value={type} onChange={(e) => changeType(e.target.value as DbType)}>
                {DB_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 14 }}>
              <div><div style={label}>Host</div><input style={input} value={host} onChange={(e) => setHost(e.target.value)} placeholder="localhost or an IP" /></div>
              <div><div style={label}>Port</div><input style={input} value={port} onChange={(e) => setPort(e.target.value)} placeholder={DB_TYPES.find((t) => t.id === type)!.port} /></div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              <div><div style={label}>Username</div><input style={input} value={user} onChange={(e) => setUser(e.target.value)} placeholder={type === "sqlserver" ? "sa" : type === "postgres" ? "postgres" : "root"} /></div>
              <div><div style={label}>Password</div><input style={input} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" /></div>
            </div>
            {error && <div style={{ color: C.red, marginBottom: 12, fontWeight: 600, fontSize: 14 }}>⚠ {error}</div>}
            <button type="submit" disabled={loading} style={{
              background: `linear-gradient(135deg, ${C.blue}, ${C.blueGlow})`, color: "#fff", border: "none",
              borderRadius: 10, padding: "11px 26px", fontWeight: 700, fontSize: 15, cursor: loading ? "default" : "pointer",
            }}>
              {loading ? "Connecting…" : "🔌 Connect"}
            </button>
          </form>
        </div>

        {/* database list (after a successful connection) */}
        {databases && (
          <div>
            <h3 style={{ fontSize: 18, margin: "0 0 12px" }}>Choose a database</h3>
            {databases.length === 0 ? (
              <div style={{ color: C.muted }}>Connected, but this server has no databases to browse.</div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 14 }}>
                {databases.map((db) => (
                  <button key={db} onClick={() => onPick(db)} style={{
                    textAlign: "left", background: C.panel, border: `1px solid ${C.border}`,
                    borderRadius: 14, padding: "18px 18px", cursor: "pointer", color: C.text,
                  }}
                    onMouseEnter={(e) => (e.currentTarget.style.borderColor = C.blue)}
                    onMouseLeave={(e) => (e.currentTarget.style.borderColor = C.border)}>
                    <div style={{ fontSize: 26, marginBottom: 8 }}>🗄️</div>
                    <div style={{ fontSize: 16, fontWeight: 700 }}>{db}</div>
                    <div style={{ color: C.blueLight, fontSize: 13, marginTop: 8, fontWeight: 600 }}>Open →</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
