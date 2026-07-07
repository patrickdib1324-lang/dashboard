import { NavLink, Route, Routes, Navigate, useLocation } from "react-router-dom";
import { useState, useEffect } from "react";
import { authMe } from "./api/client";
import Query from "./pages/Query";
import Explore from "./pages/Explore";
import Dashboards from "./pages/Dashboards";
import Login from "./pages/Login";
import ChooseDatabase from "./pages/ChooseDatabase";
import Admin from "./pages/Admin";
import { getToken, getUsername, clearAuth, isAdmin, canEdit } from "./lib/auth";
import { getSelectedDb, setSelectedDb, clearSelectedDb } from "./lib/selectedDb";
import { clearConnection } from "./lib/connection";

const RANGES = [
  { label: "30 days", days: 30 },
  { label: "60 days", days: 60 },
  { label: "90 days", days: 90 },
  { label: "180 days", days: 180 },
  { label: "365 days", days: 365 },
  { label: "All time", days: 100000 },
];

export default function App() {
  const [days, setDays] = useState(90);
  const [user, setUser] = useState<string | null>(getToken() ? getUsername() : null);
  const [db, setDb] = useState<string | null>(getSelectedDb());
  useLocation(); // keeps the bar re-rendering on navigation
  const showRange = true; // the range now works on every page
  const admin = isAdmin();
  const editor = canEdit();

  // If we hold a token but it's no longer valid (e.g. the backend restarted),
  // clear it and send the user to the login page cleanly.
  useEffect(() => {
    const t = getToken();
    if (!t) return;
    authMe(t).then((res) => {
      if (res?.error) { clearAuth(); clearSelectedDb(); setUser(null); setDb(null); }
    }).catch(() => { /* backend down — leave as-is */ });
  }, []);

  function logout() {
    clearAuth();
    clearSelectedDb();
    clearConnection();
    setUser(null);
    setDb(null);
  }

  // Back to the connect/pick screen (keeps the connection pre-filled so they can
  // reconnect or switch database/server).
  function changeDb() {
    clearSelectedDb();
    setDb(null);
  }

  // Page 1 — not signed in → login / sign-up.
  if (!user) return <Login onAuthed={(u) => setUser(u)} />;

  // Page 2 — signed in but no database chosen → database picker.
  if (!db) {
    return (
      <ChooseDatabase
        username={user}
        onLogout={logout}
        onPick={(d) => { setSelectedDb(d); setDb(d); }}
      />
    );
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <h1 className="brand">📊 BI Platform</h1>
        <p className="brand-tagline">Sales · Purchases · Stock analytics</p>
        <nav>
          <NavLink to="/explore">🧭 Explore</NavLink>
          <NavLink to="/dashboards">📊 Dashboards</NavLink>
          <NavLink to="/query">⌨️ Query</NavLink>
          {admin && <NavLink to="/admin">👑 Admin</NavLink>}
        </nav>
        <div className="sidebar-footer" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="live-dot" /> Signed in as <b style={{ color: "#cbd5e1" }}>{user}</b>
          </div>
          <div style={{ fontSize: 12, color: "#94a3b8" }}>
            {admin ? "👑 Admin" : editor ? "✏️ Editor" : "👁️ Viewer"} · 🗄️ <b style={{ color: "#cbd5e1" }}>{db}</b>
          </div>
          <button onClick={changeDb}
            style={{ background: "rgba(255,255,255,0.08)", color: "#e2e8f0", border: "1px solid rgba(255,255,255,0.15)",
              borderRadius: 8, padding: "6px", cursor: "pointer", fontWeight: 600, fontSize: 12.5 }}>
            ↔ Change database
          </button>
          <button onClick={logout}
            style={{ background: "rgba(255,255,255,0.08)", color: "#e2e8f0", border: "1px solid rgba(255,255,255,0.15)",
              borderRadius: 8, padding: "6px", cursor: "pointer", fontWeight: 600, fontSize: 12.5 }}>
            Log out
          </button>
        </div>
      </aside>

      <main className="content">
        {showRange && (
          <header className="topbar">
            <span>Date range:</span>
            {RANGES.map((r) => (
              <button
                key={r.days}
                className={days === r.days ? "range active" : "range"}
                onClick={() => setDays(r.days)}
              >
                {r.label}
              </button>
            ))}
          </header>
        )}

        <Routes>
          <Route path="/" element={<Navigate to="/explore" replace />} />
          <Route path="/explore" element={<Explore days={days} db={db} onChangeDb={changeDb} />} />
          <Route path="/dashboards" element={<Dashboards days={days} />} />
          <Route path="/query" element={<Query days={days} db={db} />} />
          {admin && <Route path="/admin" element={<Admin />} />}
          <Route path="*" element={<Navigate to="/explore" replace />} />
        </Routes>
      </main>
    </div>
  );
}
