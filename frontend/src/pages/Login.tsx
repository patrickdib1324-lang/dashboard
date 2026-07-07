import { useState } from "react";
import { authLogin, authSignup } from "../api/client";
import { setAuth } from "../lib/auth";

// Blue & black theme — matched to the UniPortal university-app login.
const C = {
  black: "#0a0e1a",
  panel: "#111726",
  blue: "#2563eb",
  blueLight: "#3b82f6",
  blueGlow: "#1d4ed8",
  text: "#e6ebf5",
  muted: "#7d8aa5",
  border: "#1e2940",
  green: "#22c55e",
  red: "#ef4444",
};

const EYE_OPEN = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" /><circle cx="12" cy="12" r="3" />
  </svg>
);
const EYE_OFF = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
    <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 11 7 11 7a13.16 13.16 0 0 1-1.67 2.68" />
    <path d="M6.61 6.61A13.526 13.526 0 0 0 1 12s4 7 11 7a9.74 9.74 0 0 0 5.39-1.61" />
    <line x1="2" x2="22" y1="2" y2="22" />
  </svg>
);

export default function Login({ onAuthed }: { onAuthed: (username: string) => void }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [msg, setMsg] = useState<{ text: string; color: string }>({ text: "", color: C.muted });
  const [loading, setLoading] = useState(false);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    setLoading(true);
    try {
      if (mode === "signup") {
        setMsg({ text: "Creating account…", color: C.muted });
        const res = await authSignup(username.trim(), email.trim(), password);
        if (res.error) { setMsg({ text: "❌ " + res.error, color: C.red }); return; }
        // Account is created but PENDING admin approval — no token yet.
        setMode("login");
        setPassword("");
        setMsg({ text: "✅ " + (res.message ?? "Account created — waiting for admin approval. Check your email."), color: C.green });
        return;
      }
      setMsg({ text: "Checking…", color: C.muted });
      const res = await authLogin(username.trim(), password);
      if (res.error) { setMsg({ text: "❌ " + res.error, color: C.red }); return; }
      setAuth(res.token, res.username, res.role, res.permission);
      onAuthed(res.username);
    } catch (err: any) {
      setMsg({ text: "❌ " + (err.message ?? "Request failed — is the backend running on :4000?"), color: C.red });
    } finally {
      setLoading(false);
    }
  }

  const label: React.CSSProperties = { fontSize: 12, color: C.muted, marginBottom: 6 };
  const input: React.CSSProperties = {
    width: "100%", background: C.black, color: C.text, border: `1px solid ${C.border}`,
    borderRadius: 10, padding: 12, marginBottom: 16, outline: "none", fontSize: 15,
  };

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 1000,
      background: `radial-gradient(circle at 30% 20%, #10203f, ${C.black})`,
      display: "flex", alignItems: "center", justifyContent: "center", padding: 20,
      fontFamily: "'Segoe UI', system-ui, sans-serif",
    }}>
      <form onSubmit={submit} style={{
        background: C.panel, border: `1px solid ${C.border}`, borderRadius: 18,
        padding: 40, width: 360, maxWidth: "90vw", boxShadow: "0 20px 60px rgba(0,0,0,.5)",
        color: C.text,
      }}>
        <div style={{ textAlign: "center", marginBottom: 26 }}>
          <div style={{ fontSize: 40 }}>📊</div>
          <div style={{ fontSize: 24, fontWeight: 700 }}>
            BI<span style={{ color: C.blueLight }}>Platform</span>
          </div>
          <div style={{ color: C.muted, fontSize: 13, marginTop: 4 }}>
            {mode === "login" ? "Sign in to continue" : "Create your account"}
          </div>
        </div>

        <div style={label}>Username</div>
        <input style={input} value={username} autoFocus placeholder="e.g. patrick"
          onChange={(e) => setUsername(e.target.value)} />

        {mode === "signup" && (
          <>
            <div style={label}>Email</div>
            <input style={input} value={email} type="email" placeholder="you@gmail.com"
              onChange={(e) => setEmail(e.target.value)} />
          </>
        )}

        <div style={label}>Password</div>
        <div style={{ position: "relative", marginBottom: 20 }}>
          <input style={{ ...input, marginBottom: 0, paddingRight: 44 }}
            type={showPass ? "text" : "password"} value={password} placeholder="••••••"
            onChange={(e) => setPassword(e.target.value)} />
          <span onClick={() => setShowPass((s) => !s)} title="Show / hide password"
            style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", cursor: "pointer", color: "#fff", display: "flex" }}>
            {showPass ? EYE_OFF : EYE_OPEN}
          </span>
        </div>

        <button type="submit" disabled={loading} style={{
          width: "100%", color: "#fff", border: "none", borderRadius: 10, padding: 13,
          fontWeight: 600, fontSize: 15, cursor: loading ? "default" : "pointer",
          background: mode === "login"
            ? `linear-gradient(135deg, ${C.blue}, ${C.blueGlow})`
            : `linear-gradient(135deg, ${C.green}, #16a34a)`,
        }}>
          {loading ? "Please wait…" : mode === "login" ? "Sign In →" : "📩 Sign Up"}
        </button>

        <div style={{ textAlign: "center", fontSize: 13, marginTop: 16, color: C.muted }}>
          {mode === "login" ? (
            <>New here?{" "}
              <a onClick={() => { setMode("signup"); setMsg({ text: "", color: C.muted }); }}
                style={{ color: C.blueLight, cursor: "pointer", fontWeight: 600 }}>Create an account</a>
            </>
          ) : (
            <>Already have an account?{" "}
              <a onClick={() => { setMode("login"); setMsg({ text: "", color: C.muted }); }}
                style={{ color: C.blueLight, cursor: "pointer", fontWeight: 600 }}>Sign in</a>
            </>
          )}
        </div>

        <div style={{ textAlign: "center", fontSize: 13, marginTop: 14, minHeight: 18, color: msg.color }}>
          {msg.text}
        </div>
      </form>
    </div>
  );
}
