import React, { useState } from "react";
import { MoonIcon, NorthstarLogo, SunIcon } from "./Icons";

const DEMO_ACCOUNTS = [
  {
    label: "Customer demo",
    email: "demo@retail.test",
    password: "Demo123!",
    note: "Customer #1",
  },
  {
    label: "Admin demo",
    email: "admin@retail.test",
    password: "Admin123!",
    note: "Customer #2",
  },
];

function formatEngineLabel(health) {
  if (!health) return "Local demo mode";
  if (health.llm_mode === "openai") {
    return `OpenAI (${health.openai_model || "gpt-4o-mini"})`;
  }
  if (health.llm_mode === "gemini") {
    return `Gemini (${health.gemini_model})`;
  }
  return "Local demo mode";
}

function formatRagLabel(health) {
  if (!health) return "";
  const strategy = health.rag_strategy
    ? health.rag_strategy.charAt(0).toUpperCase() + health.rag_strategy.slice(1)
    : "Hybrid";
  const store = health.rag_mode === "chroma" ? "Chroma" : "TF-IDF";
  return `${strategy} RAG (${store})`;
}

export function LoginView({
  onLogin,
  health,
  healthError,
  theme,
  onToggleTheme,
  sessionNotice,
}) {
  const [email, setEmail] = useState("demo@retail.test");
  const [password, setPassword] = useState("Demo123!");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter both your email and password.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      await onLogin(email.trim(), password);
    } catch (err) {
      setError(err?.message || "Unable to sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemoAccount(account) {
    setEmail(account.email);
    setPassword(account.password);
    setError("");
  }

  return (
    <div className="login-shell">
      <div className="login-topbar">
        <div className="brand-lockup">
          <span className="brand-mark">
            <NorthstarLogo size={18} />
          </span>
          <span className="brand-name">Northstar</span>
        </div>

        <button
          type="button"
          className="icon-glass-btn"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === "light" ? "dark" : "light"} appearance`}
          title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
        >
          {theme === "light" ? <MoonIcon size={16} /> : <SunIcon size={16} />}
        </button>
      </div>

      <main className="login-center">
        <section className="login-card glass-panel" aria-labelledby="login-heading">
          <div className="login-header">
            <div className="login-emblem">
              <NorthstarLogo size={24} />
            </div>
            <h1 id="login-heading" className="login-title">
              Northstar Care
            </h1>
            <p className="login-subtitle">
              Sign in to track orders, explore products, and review store policies.
            </p>
          </div>

          {sessionNotice && (
            <div className="notice-banner" role="status">
              {sessionNotice}
            </div>
          )}

          {error && (
            <div className="error-banner" role="alert">
              {error}
            </div>
          )}

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            <label className="field-group">
              <span className="field-label">Email</span>
              <input
                type="email"
                autoComplete="email"
                className="glass-input"
                placeholder="name@retail.test"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
                required
              />
            </label>

            <label className="field-group">
              <span className="field-label">Password</span>
              <input
                type="password"
                autoComplete="current-password"
                className="glass-input"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                required
              />
            </label>

            <button
              type="submit"
              className="primary-pill-btn"
              disabled={submitting}
            >
              {submitting ? "Signing in…" : "Continue"}
            </button>
          </form>

          <div className="demo-divider">
            <span>Demo credentials</span>
          </div>

          <div className="demo-chips">
            {DEMO_ACCOUNTS.map((account) => {
              const isSelected = email === account.email && password === account.password;
              return (
                <button
                  key={account.email}
                  type="button"
                  className={`demo-chip ${isSelected ? "is-selected" : ""}`}
                  onClick={() => fillDemoAccount(account)}
                  disabled={submitting}
                >
                  <span className="demo-chip-title">{account.label}</span>
                  <span className="demo-chip-meta">{account.email}</span>
                </button>
              );
            })}
          </div>
        </section>

        <div className="health-footnote">
          <span
            className={`status-dot ${health ? "is-online" : "is-offline"}`}
            aria-hidden="true"
          />
          {health ? (
            <span>
              API connected · {formatEngineLabel(health)} · {formatRagLabel(health)} ·{" "}
              {health.data?.orders?.toLocaleString() ?? "1,000"} orders indexed
            </span>
          ) : (
            <span>{healthError || "Connecting to support backend…"}</span>
          )}
        </div>
      </main>
    </div>
  );
}
