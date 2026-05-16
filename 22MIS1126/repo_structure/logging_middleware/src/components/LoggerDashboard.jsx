// ============================================================
// LoggerDashboard.jsx
// Interactive UI to test your logging middleware
// ============================================================

import { useState } from "react";
import { Log } from "../logger/logger";

const STACKS = ["frontend", "backend"];
const LEVELS = ["debug", "info", "warn", "error", "fatal"];

const PACKAGES = {
  backend: ["cache", "controller", "cron_job", "db", "domain", "handler", "repository", "route", "service", "auth", "config", "middleware", "utils"],
  frontend: ["api", "component", "hook", "page", "state", "style", "auth", "config", "middleware", "utils"],
};

const LEVEL_COLORS = {
  debug: "#6366f1",
  info:  "#22c55e",
  warn:  "#f59e0b",
  error: "#ef4444",
  fatal: "#dc2626",
};

const EXAMPLE_LOGS = [
  { stack: "backend",  level: "info",  pkg: "service",    message: "User login successful" },
  { stack: "backend",  level: "error", pkg: "handler",    message: "received string, expected bool" },
  { stack: "backend",  level: "fatal", pkg: "db",         message: "Critical database connection failure." },
  { stack: "backend",  level: "warn",  pkg: "cache",      message: "Cache miss ratio exceeded threshold" },
  { stack: "frontend", level: "debug", pkg: "component",  message: "Button component rendered" },
  { stack: "frontend", level: "info",  pkg: "api",        message: "Fetched user data successfully" },
  { stack: "frontend", level: "error", pkg: "hook",       message: "useAuth hook failed to resolve token" },
];

export default function LoggerDashboard() {
  const [stack,   setStack]   = useState("frontend");
  const [level,   setLevel]   = useState("info");
  const [pkg,     setPkg]     = useState("component");
  const [message, setMessage] = useState("");
  const [logs,    setLogs]    = useState([]);
  const [sending, setSending] = useState(false);

  async function sendLog(s = stack, l = level, p = pkg, m = message) {
    if (!m.trim()) return alert("Please enter a message.");
    setSending(true);
    const result = await Log(s, l, p, m);
    const entry = {
      id: Date.now(),
      stack: s, level: l, pkg: p, message: m,
      status: result ? "success" : "failed",
      logID: result?.logID || null,
      time: new Date().toLocaleTimeString(),
    };
    setLogs(prev => [entry, ...prev]);
    setSending(false);
  }

  async function sendExample(ex) {
    const result = await Log(ex.stack, ex.level, ex.pkg, ex.message);
    const entry = {
      id: Date.now(),
      ...ex,
      status: result ? "success" : "failed",
      logID: result?.logID || null,
      time: new Date().toLocaleTimeString(),
    };
    setLogs(prev => [entry, ...prev]);
  }

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div style={styles.headerInner}>
          <div>
            <p style={styles.company}>AFFORD MED · EVALUATION</p>
            <h1 style={styles.title}>Logging Middleware</h1>
          </div>
          <div style={styles.badge}>
            <span style={styles.dot} />
            Connected
          </div>
        </div>
      </header>

      <main style={styles.main}>
        {/* LEFT: Send a Log */}
        <section style={styles.card}>
          <h2 style={styles.cardTitle}>Send a Log</h2>

          <label style={styles.label}>Stack</label>
          <div style={styles.pills}>
            {STACKS.map(s => (
              <button key={s} onClick={() => { setStack(s); setPkg(PACKAGES[s][0]); }}
                style={{ ...styles.pill, ...(stack === s ? styles.pillActive : {}) }}>
                {s}
              </button>
            ))}
          </div>

          <label style={styles.label}>Level</label>
          <div style={styles.pills}>
            {LEVELS.map(l => (
              <button key={l} onClick={() => setLevel(l)}
                style={{ ...styles.pill, ...(level === l ? { ...styles.pillActive, background: LEVEL_COLORS[l] } : {}) }}>
                {l}
              </button>
            ))}
          </div>

          <label style={styles.label}>Package</label>
          <select value={pkg} onChange={e => setPkg(e.target.value)} style={styles.select}>
            {PACKAGES[stack].map(p => <option key={p}>{p}</option>)}
          </select>

          <label style={styles.label}>Message</label>
          <textarea
            value={message}
            onChange={e => setMessage(e.target.value)}
            placeholder="Describe what happened in your app..."
            style={styles.textarea}
            rows={3}
          />

          <button onClick={() => sendLog()} disabled={sending} style={styles.sendBtn}>
            {sending ? "Sending…" : "▶ Send Log"}
          </button>
        </section>

        {/* RIGHT: Quick Examples */}
        <section style={styles.card}>
          <h2 style={styles.cardTitle}>Quick Examples</h2>
          <p style={styles.hint}>Click any example to send it instantly.</p>
          <div style={styles.exampleList}>
            {EXAMPLE_LOGS.map((ex, i) => (
              <button key={i} onClick={() => sendExample(ex)} style={styles.exampleBtn}>
                <span style={{ ...styles.levelTag, background: LEVEL_COLORS[ex.level] }}>{ex.level}</span>
                <span style={styles.exStack}>[{ex.stack}/{ex.pkg}]</span>
                <span style={styles.exMsg}>{ex.message}</span>
              </button>
            ))}
          </div>
        </section>
      </main>

      {/* Log History */}
      {logs.length > 0 && (
        <section style={styles.historyCard}>
          <h2 style={styles.cardTitle}>Log History ({logs.length})</h2>
          <div style={styles.logList}>
            {logs.map(log => (
              <div key={log.id} style={{ ...styles.logEntry, borderLeft: `3px solid ${LEVEL_COLORS[log.level]}` }}>
                <div style={styles.logTop}>
                  <span style={{ ...styles.levelTag, background: LEVEL_COLORS[log.level] }}>{log.level}</span>
                  <span style={styles.logMeta}>{log.stack} / {log.pkg}</span>
                  <span style={{ ...styles.statusTag, color: log.status === "success" ? "#22c55e" : "#ef4444" }}>
                    {log.status === "success" ? "✓ sent" : "✗ failed"}
                  </span>
                  <span style={styles.logTime}>{log.time}</span>
                </div>
                <p style={styles.logMsg}>{log.message}</p>
                {log.logID && <p style={styles.logID}>ID: {log.logID}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Code snippet */}
      <section style={styles.codeCard}>
        <h2 style={styles.cardTitle}>How to Use in Your Code</h2>
        <pre style={styles.code}>{`import { Log, logger, initLogger } from "./logger/logger";

// 1. Initialize once in App.jsx (already done)
initLogger({ email, name, rollNo, accessCode, clientID, clientSecret });

// 2. Use Log() anywhere:
await Log("frontend", "info", "component", "UserCard rendered");
await Log("backend",  "error", "db",       "Query timeout after 30s");
await Log("frontend", "warn",  "hook",     "useAuth: token expiring soon");

// 3. Or use convenience wrappers:
await logger.info("frontend", "page", "Home page loaded");
await logger.fatal("backend", "service", "Payment service unreachable");`}
        </pre>
      </section>
    </div>
  );
}

const styles = {
  page: { minHeight: "100vh", background: "#0d0f14", color: "#e2e8f0", fontFamily: "'Courier New', monospace", padding: "0 0 60px" },
  header: { background: "#111318", borderBottom: "1px solid #1e2330", padding: "24px 32px" },
  headerInner: { maxWidth: 1100, margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center" },
  company: { margin: 0, fontSize: 11, letterSpacing: "0.15em", color: "#6b7280", textTransform: "uppercase" },
  title: { margin: "4px 0 0", fontSize: 28, fontWeight: 700, color: "#f1f5f9", letterSpacing: "-0.5px" },
  badge: { display: "flex", alignItems: "center", gap: 8, background: "#16231a", border: "1px solid #22c55e33", color: "#22c55e", borderRadius: 20, padding: "6px 14px", fontSize: 13 },
  dot: { width: 7, height: 7, borderRadius: "50%", background: "#22c55e", display: "inline-block", boxShadow: "0 0 6px #22c55e" },
  main: { maxWidth: 1100, margin: "32px auto", padding: "0 24px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 },
  card: { background: "#111318", border: "1px solid #1e2330", borderRadius: 12, padding: 24 },
  cardTitle: { margin: "0 0 20px", fontSize: 16, fontWeight: 600, color: "#f1f5f9", letterSpacing: "0.02em" },
  label: { display: "block", fontSize: 11, letterSpacing: "0.1em", color: "#6b7280", textTransform: "uppercase", marginBottom: 8, marginTop: 16 },
  pills: { display: "flex", flexWrap: "wrap", gap: 8 },
  pill: { background: "#1a1d26", border: "1px solid #2a2f3e", color: "#94a3b8", borderRadius: 6, padding: "6px 14px", fontSize: 13, cursor: "pointer" },
  pillActive: { background: "#6366f1", border: "1px solid #6366f1", color: "#fff" },
  select: { width: "100%", background: "#1a1d26", border: "1px solid #2a2f3e", color: "#e2e8f0", borderRadius: 6, padding: "8px 12px", fontSize: 13, fontFamily: "inherit" },
  textarea: { width: "100%", background: "#1a1d26", border: "1px solid #2a2f3e", color: "#e2e8f0", borderRadius: 6, padding: "10px 12px", fontSize: 13, fontFamily: "inherit", resize: "vertical", boxSizing: "border-box" },
  sendBtn: { marginTop: 20, width: "100%", background: "#6366f1", color: "#fff", border: "none", borderRadius: 8, padding: "12px", fontSize: 14, fontWeight: 600, cursor: "pointer", letterSpacing: "0.05em" },
  hint: { margin: "-8px 0 16px", fontSize: 12, color: "#4b5563" },
  exampleList: { display: "flex", flexDirection: "column", gap: 8 },
  exampleBtn: { background: "#1a1d26", border: "1px solid #2a2f3e", borderRadius: 8, padding: "10px 14px", display: "flex", alignItems: "center", gap: 10, cursor: "pointer", textAlign: "left" },
  levelTag: { borderRadius: 4, padding: "2px 8px", fontSize: 11, fontWeight: 700, color: "#fff", textTransform: "uppercase", flexShrink: 0 },
  exStack: { color: "#6b7280", fontSize: 12, flexShrink: 0 },
  exMsg: { color: "#cbd5e1", fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  historyCard: { maxWidth: 1100, margin: "0 auto 24px", padding: "0 24px" },
  logList: { display: "flex", flexDirection: "column", gap: 8 },
  logEntry: { background: "#111318", border: "1px solid #1e2330", borderRadius: 8, padding: "12px 16px" },
  logTop: { display: "flex", alignItems: "center", gap: 10, marginBottom: 6 },
  logMeta: { color: "#6b7280", fontSize: 12 },
  statusTag: { fontSize: 12, fontWeight: 600, marginLeft: "auto" },
  logTime: { color: "#374151", fontSize: 11 },
  logMsg: { margin: 0, fontSize: 13, color: "#cbd5e1" },
  logID: { margin: "4px 0 0", fontSize: 11, color: "#4b5563" },
  codeCard: { maxWidth: 1100, margin: "0 auto", padding: "0 24px" },
  code: { background: "#0a0c10", border: "1px solid #1e2330", borderRadius: 8, padding: 20, fontSize: 13, color: "#86efac", lineHeight: 1.7, overflowX: "auto", margin: 0 },
};
