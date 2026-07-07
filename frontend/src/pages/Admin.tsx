import { useEffect, useState } from "react";
import { adminListUsers, adminSetAccess, adminSetStatus } from "../api/client";
import { getToken, getUsername } from "../lib/auth";

type Row = { username: string; email?: string; role: string; permission: string; status?: string; created_at?: string };

export default function Admin() {
  const token = getToken();
  const me = getUsername();
  const [users, setUsers] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const res = await adminListUsers(token);
      if (res.error) setError(res.error);
      else setUsers(res.users ?? []);
    } catch (e: any) {
      setError(e.message ?? "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  async function change(u: Row, role: string, permission: string) {
    setMsg("");
    const res = await adminSetAccess(token, u.username, role, permission);
    if (res.error) { setError(res.error); return; }
    setMsg(`Updated ${u.username}.`);
    load();
  }

  async function decide(u: Row, status: "approved" | "rejected") {
    setMsg("");
    const res = await adminSetStatus(token, u.username, status);
    if (res.error) { setError(res.error); return; }
    setMsg(`${status === "approved" ? "✅ Approved" : "🚫 Rejected"} ${u.username} — an email was sent to them.`);
    load();
  }

  const pending = users.filter((u) => u.status === "pending");

  const sel: React.CSSProperties = {
    padding: "5px 8px", borderRadius: 8, border: "1px solid var(--border)",
    background: "var(--black)", color: "var(--text)", fontSize: 13,
  };

  return (
    <div>
      <h2>Admin <span style={{ fontSize: 14, color: "#6b7280", fontWeight: 400 }}>— manage user access</span></h2>
      <p style={{ color: "#6b7280", marginTop: -8 }}>
        Give people access to the dashboards and choose whether they can just <b>view</b> or also <b>edit</b>.
        Make someone an <b>admin</b> to let them manage everything.
      </p>

      {error && <div className="panel" style={{ borderLeft: "4px solid #dc2626", color: "#f87171" }}><b>Error:</b> {error}</div>}
      {msg && <div style={{ color: "#22c55e", fontWeight: 600, marginBottom: 12 }}>✓ {msg}</div>}

      {/* pending approvals — accounts waiting to be let in */}
      {pending.length > 0 && (
        <div className="panel" style={{ borderLeft: "4px solid #f59e0b" }}>
          <h3 style={{ marginTop: 0 }}>⏳ Pending approvals <span style={{ color: "#9ca3af", fontWeight: 400, fontSize: 13 }}>— {pending.length} waiting</span></h3>
          <div style={{ overflowX: "auto" }}>
            <table className="table">
              <thead><tr><th>User</th><th>Email</th><th>Requested</th><th>Decision</th></tr></thead>
              <tbody>
                {pending.map((u) => (
                  <tr key={u.username}>
                    <td><b>{u.username}</b></td>
                    <td style={{ color: "#9ca3af" }}>{u.email || "—"}</td>
                    <td style={{ color: "#9ca3af", fontSize: 12 }}>{String(u.created_at ?? "").slice(0, 10)}</td>
                    <td style={{ display: "flex", gap: 8 }}>
                      <button onClick={() => decide(u, "approved")}
                        style={{ background: "#16a34a", color: "#fff", border: "none", borderRadius: 8, padding: "6px 14px", cursor: "pointer", fontWeight: 700 }}>✅ Approve</button>
                      <button onClick={() => decide(u, "rejected")}
                        style={{ background: "transparent", color: "#ef4444", border: "1px solid #ef4444", borderRadius: 8, padding: "6px 14px", cursor: "pointer", fontWeight: 700 }}>🚫 Reject</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ color: "#9ca3af", fontSize: 12, marginTop: 8 }}>Approving or rejecting sends the user an email with the result.</div>
        </div>
      )}

      <div className="panel">
        {loading ? <div style={{ color: "#6b7280" }}>Loading users…</div> : (
          <div style={{ overflowX: "auto" }}>
            <table className="table">
              <thead>
                <tr><th>User</th><th>Email</th><th>Status</th><th>Role</th><th>Can edit?</th><th>Joined</th></tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isAdmin = u.role === "admin";
                  const isMe = u.username.toLowerCase() === (me ?? "").toLowerCase();
                  const status = u.status ?? "approved";
                  const statusColor = status === "approved" ? "#22c55e" : status === "pending" ? "#f59e0b" : "#ef4444";
                  return (
                    <tr key={u.username}>
                      <td><b>{u.username}</b>{isMe && <span style={{ color: "#3b82f6", fontSize: 12 }}> (you)</span>}</td>
                      <td style={{ color: "#9ca3af", fontSize: 13 }}>{u.email || "—"}</td>
                      <td>
                        <span style={{ color: statusColor, fontWeight: 700, fontSize: 13 }}>
                          {status === "approved" ? "✅ approved" : status === "pending" ? "⏳ pending" : "🚫 rejected"}
                        </span>
                        {!isAdmin && !isMe && status !== "approved" && (
                          <button onClick={() => decide(u, "approved")}
                            style={{ marginLeft: 8, background: "transparent", color: "#22c55e", border: "1px solid #22c55e", borderRadius: 6, padding: "2px 8px", cursor: "pointer", fontSize: 11, fontWeight: 700 }}>approve</button>
                        )}
                        {!isAdmin && !isMe && status === "approved" && (
                          <button onClick={() => decide(u, "rejected")}
                            style={{ marginLeft: 8, background: "transparent", color: "#ef4444", border: "1px solid #ef4444", borderRadius: 6, padding: "2px 8px", cursor: "pointer", fontSize: 11, fontWeight: 700 }}>revoke</button>
                        )}
                      </td>
                      <td>
                        <select style={sel} value={u.role} disabled={isMe}
                          onChange={(e) => change(u, e.target.value, u.permission)}>
                          <option value="user">👤 User</option>
                          <option value="admin">👑 Admin</option>
                        </select>
                      </td>
                      <td>
                        <select style={sel} value={isAdmin ? "edit" : u.permission} disabled={isAdmin || isMe}
                          onChange={(e) => change(u, u.role, e.target.value)}>
                          <option value="view">👁️ View only</option>
                          <option value="edit">✏️ Can edit</option>
                        </select>
                      </td>
                      <td style={{ color: "#9ca3af", fontSize: 12 }}>{String(u.created_at ?? "").slice(0, 10)}</td>
                    </tr>
                  );
                })}
                {users.length === 0 && <tr><td colSpan={6} style={{ color: "#6b7280" }}>No users yet.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div style={{ color: "#6b7280", fontSize: 13 }}>
        <b>👁️ View</b> = can see dashboards · <b>✏️ Edit</b> = can also create/edit/delete · <b>👑 Admin</b> = full control + sees everyone's dashboards.
      </div>
    </div>
  );
}
