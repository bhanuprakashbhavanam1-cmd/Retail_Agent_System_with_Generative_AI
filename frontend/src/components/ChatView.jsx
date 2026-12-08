import React, { useEffect, useRef, useState } from "react";
import { ApiError, fetchAgents, runSpecialistAgent } from "../api";
import { AgentProgressBar } from "./AgentProgressBar";
import {
  ArrowUpIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  CpuIcon,
  FileTextIcon,
  IntentIcon,
  LayoutGridIcon,
  LogOutIcon,
  MessageSquareIcon,
  MoonIcon,
  NorthstarLogo,
  PlusIcon,
  RefreshIcon,
  SidebarIcon,
  SunIcon,
  TrashIcon,
} from "./Icons";

const STARTER_PROMPTS = [
  {
    intent: "order",
    title: "Order status",
    prompt: "Where is my latest order?",
  },
  {
    intent: "product",
    title: "Product catalog",
    prompt: "Recommend wireless headphones in stock",
  },
  {
    intent: "returns",
    title: "Returns & refunds",
    prompt: "How do I return an item for a refund?",
  },
  {
    intent: "loyalty",
    title: "Rewards check",
    prompt: "How many loyalty points do I have?",
  },
  {
    intent: "policy",
    title: "Store policies",
    prompt: "What are your shipping and payment policies?",
  },
];

const AGENT_SAMPLE_QUESTIONS = {
  order: "Where is my latest order?",
  product: "Show me cotton shirts or wireless headphones in stock",
  returns: "How do I return an item within 30 days?",
  loyalty: "How many loyalty points do I have?",
  policy: "How long does standard shipping take?",
};

const INTENT_LABELS = {
  order: "Order",
  product: "Product",
  returns: "Returns",
  loyalty: "Loyalty",
  policy: "Policy",
};

const WORKSPACE_MODES = [
  { id: "chat", label: "Support chat", icon: MessageSquareIcon },
  { id: "agents", label: "Agent workspace", icon: CpuIcon },
  { id: "overview", label: "Overview", icon: LayoutGridIcon },
];

function formatTime(isoString) {
  if (!isoString) return "";
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(isoString));
  } catch {
    return "";
  }
}

function getEngineName(health) {
  if (!health) return "offline";
  if (health.llm_mode === "openai") return health.openai_model || "gpt-4o-mini";
  if (health.llm_mode === "gemini") return health.gemini_model || "gemini";
  return "local-demo";
}

function formatRagStrategy(health) {
  const strategy = health?.rag_strategy
    ? health.rag_strategy.charAt(0).toUpperCase() + health.rag_strategy.slice(1)
    : "Hybrid";
  const index = health?.rag_mode === "chroma" ? "Chroma" : "TF-IDF";
  return `${strategy} (${index})`;
}

function SourceBadges({ sources }) {
  if (!Array.isArray(sources) || sources.length === 0) return null;
  return (
    <div className="source-chips" aria-label="Retrieved sources">
      {sources.map((src, idx) => (
        <span key={`${src.type || "src"}-${src.id || idx}`} className="source-chip">
          <FileTextIcon size={11} />
          <span>{src.title || src.type}</span>
          {typeof src.score === "number" && (
            <span className="source-score">{src.score.toFixed(2)}</span>
          )}
        </span>
      ))}
    </div>
  );
}

export function ChatView({
  token,
  user,
  sessions,
  activeSessionId,
  messages,
  loadingSessions,
  loadingHistory,
  deletingSessionId,
  streamingProgress,
  isStreaming,
  error,
  onSelectSession,
  onNewChat,
  onDeleteSession,
  onSendMessage,
  onDismissError,
  onSessionExpired,
  onSignOut,
  health,
  onRefreshHealth,
  theme,
  onToggleTheme,
}) {
  const [workspaceMode, setWorkspaceMode] = useState("chat");
  const [draft, setDraft] = useState("");
  const [copiedId, setCopiedId] = useState(null);
  const [showSystemInfo, setShowSystemInfo] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth > 860 : true
  );

  // Agent Workspace state
  const [agentsList, setAgentsList] = useState([]);
  const [selectedAgent, setSelectedAgent] = useState("order");
  const [agentQuestion, setAgentQuestion] = useState(AGENT_SAMPLE_QUESTIONS.order);
  const [agentResult, setAgentResult] = useState(null);
  const [runningAgent, setRunningAgent] = useState(false);
  const [agentError, setAgentError] = useState("");

  const endRef = useRef(null);
  const textareaRef = useRef(null);
  const popoverRef = useRef(null);

  useEffect(() => {
    if (workspaceMode === "chat") {
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [workspaceMode, messages.length, isStreaming, streamingProgress?.completedAgents?.length]);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (popoverRef.current && !popoverRef.current.contains(event.target)) {
        setShowSystemInfo(false);
      }
    }
    if (showSystemInfo) {
      document.addEventListener("mousedown", handleOutsideClick);
      return () => document.removeEventListener("mousedown", handleOutsideClick);
    }
  }, [showSystemInfo]);

  useEffect(() => {
    if (!confirmDelete) return;
    const timer = setTimeout(() => setConfirmDelete(false), 3000);
    return () => clearTimeout(timer);
  }, [confirmDelete]);

  useEffect(() => {
    setConfirmDelete(false);
  }, [activeSessionId]);

  useEffect(() => {
    if (workspaceMode !== "agents" || agentsList.length > 0 || !token) return;
    let cancelled = false;
    fetchAgents(token)
      .then((data) => {
        if (cancelled) return;
        const list = data.agents || [];
        setAgentsList(list);
        if (list.length > 0 && !list.some((a) => a.id === selectedAgent)) {
          setSelectedAgent(list[0].id);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          onSessionExpired?.("Your session expired. Please sign in again.");
        } else {
          setAgentError(err?.message || "Unable to load specialist agents.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceMode, agentsList.length, token, selectedAgent, onSessionExpired]);

  function switchMode(mode) {
    setWorkspaceMode(mode);
    if (window.innerWidth <= 860) {
      setSidebarOpen(false);
    }
  }

  function handleNewChatClick() {
    if (isStreaming) return;
    setWorkspaceMode("chat");
    onNewChat?.();
    textareaRef.current?.focus();
    if (window.innerWidth <= 860) {
      setSidebarOpen(false);
    }
  }

  function handleSelectSessionClick(sessionId) {
    setWorkspaceMode("chat");
    onSelectSession?.(sessionId);
    if (window.innerWidth <= 860) {
      setSidebarOpen(false);
    }
  }

  async function handleDeleteCurrentSession() {
    if (!activeSessionId || isStreaming || deletingSessionId) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setConfirmDelete(false);
    await onDeleteSession?.(activeSessionId);
  }

  function resizeTextarea(element) {
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`;
  }

  function handleDraftChange(event) {
    setDraft(event.target.value);
    resizeTextarea(event.target);
  }

  async function submitText(text) {
    const trimmed = text.trim();
    if (!trimmed || isStreaming) return;
    setDraft("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    await onSendMessage(trimmed);
    textareaRef.current?.focus();
  }

  function handleKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submitText(draft);
    }
  }

  async function handleCopy(id, text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard write unavailable
    }
  }

  async function handleRunAgent(event) {
    event?.preventDefault();
    const q = agentQuestion.trim();
    if (!q || runningAgent) return;
    setAgentError("");
    setRunningAgent(true);
    try {
      const res = await runSpecialistAgent(token, selectedAgent, q);
      setAgentResult(res);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired?.("Your session expired. Please sign in again.");
        return;
      }
      setAgentError(err?.message || "Could not run specialist agent.");
    } finally {
      setRunningAgent(false);
    }
  }

  const remainingChars = 2000 - draft.length;
  const activeSession = sessions.find((s) => s.session_id === activeSessionId);
  const engineLabel = getEngineName(health);
  const ragLabel = formatRagStrategy(health);

  const fallbackAgents = [
    { id: "order", name: "Order specialist", endpoint: "/agents/order" },
    { id: "product", name: "Product specialist", endpoint: "/agents/product" },
    { id: "returns", name: "Returns specialist", endpoint: "/agents/returns" },
    { id: "loyalty", name: "Loyalty specialist", endpoint: "/agents/loyalty" },
    { id: "policy", name: "Store policy specialist (RAG)", endpoint: "/agents/policy" },
  ];
  const displayAgents = agentsList.length > 0 ? agentsList : fallbackAgents;

  return (
    <div className={`gpt-workspace ${sidebarOpen ? "sidebar-open" : "sidebar-closed"}`}>
      {sidebarOpen && (
        <div
          className="sidebar-scrim"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className="gpt-sidebar glass-sidebar" aria-label="Conversation sidebar">
        <div className="sidebar-top">
          <div className="brand-lockup">
            <span className="brand-mark">
              <NorthstarLogo size={16} />
            </span>
            <span className="brand-name">Northstar</span>
          </div>

          <button
            type="button"
            className="sidebar-icon-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <SidebarIcon size={16} />
          </button>
        </div>

        <div className="sidebar-mode-nav" role="navigation" aria-label="Workspace pages">
          {WORKSPACE_MODES.map((mode) => {
            const Icon = mode.icon;
            const isActive = workspaceMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                className={`sidebar-mode-btn ${isActive ? "is-active glass-panel" : ""}`}
                onClick={() => switchMode(mode.id)}
              >
                <Icon size={14} />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>

        <div className="sidebar-actions">
          <button
            type="button"
            className="new-chat-btn glass-panel"
            onClick={handleNewChatClick}
            disabled={isStreaming}
          >
            <PlusIcon size={15} />
            <span>New chat</span>
          </button>
        </div>

        <div className="sidebar-section-head">
          <span>Conversations</span>
          {activeSessionId && (
            <button
              type="button"
              className={`sidebar-clear-link ${confirmDelete ? "is-confirming" : ""}`}
              onClick={handleDeleteCurrentSession}
              disabled={isStreaming || Boolean(deletingSessionId)}
              title={
                confirmDelete
                  ? "Click again to delete this conversation"
                  : "Delete current conversation"
              }
            >
              <TrashIcon size={12} />
              <span>
                {deletingSessionId === activeSessionId
                  ? "Deleting…"
                  : confirmDelete
                    ? "Confirm?"
                    : "Delete"}
              </span>
            </button>
          )}
        </div>

        <nav className="sidebar-history" aria-label="Saved conversations">
          {loadingSessions ? (
            <div className="sidebar-empty">Loading conversations…</div>
          ) : sessions.length === 0 ? (
            <div className="sidebar-empty">
              No saved conversations yet. Ask a question to start.
            </div>
          ) : (
            sessions.map((session) => {
              const isSelected =
                workspaceMode === "chat" && session.session_id === activeSessionId;
              return (
                <div
                  key={session.session_id}
                  className={`history-item-row ${isSelected ? "is-selected" : ""}`}
                >
                  <button
                    type="button"
                    className={`history-item ${isSelected ? "is-active" : ""}`}
                    onClick={() => handleSelectSessionClick(session.session_id)}
                    title={session.title}
                  >
                    <MessageSquareIcon size={13} />
                    <span className="history-item-text">
                      {session.title || "New conversation"}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="history-delete-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSession?.(session.session_id);
                    }}
                    disabled={isStreaming || deletingSessionId === session.session_id}
                    aria-label={`Delete ${session.title || "conversation"}`}
                    title="Delete conversation"
                  >
                    <TrashIcon size={12} />
                  </button>
                </div>
              );
            })
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user glass-panel">
            <span className="user-avatar" aria-hidden="true">
              {user?.email?.slice(0, 1).toUpperCase() || "U"}
            </span>
            <div className="sidebar-user-meta">
              <span className="sidebar-user-email">{user?.email}</span>
              <span className="sidebar-user-role">{user?.role} account</span>
            </div>
            <button
              type="button"
              className="sidebar-icon-btn"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOutIcon size={15} />
            </button>
          </div>
        </div>
      </aside>

      <div className="gpt-main-column">
        <header className="gpt-topbar">
          <div className="topbar-left">
            {!sidebarOpen && (
              <div className="topbar-collapsed-actions">
                <button
                  type="button"
                  className="icon-glass-btn"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Open sidebar"
                  title="Open sidebar"
                >
                  <SidebarIcon size={16} />
                </button>
                <button
                  type="button"
                  className="icon-glass-btn"
                  onClick={handleNewChatClick}
                  disabled={isStreaming}
                  aria-label="New chat"
                  title="New chat"
                >
                  <PlusIcon size={15} />
                </button>
              </div>
            )}

            <div className="system-pill-wrap" ref={popoverRef}>
              <button
                type="button"
                className="model-selector-pill glass-panel"
                onClick={() => setShowSystemInfo((open) => !open)}
                aria-expanded={showSystemInfo}
              >
                <span
                  className={`status-dot ${health ? "is-online" : "is-offline"}`}
                  aria-hidden="true"
                />
                <span className="model-selector-name">Northstar</span>
                <span className="model-selector-sub">{engineLabel}</span>
                <ChevronDownIcon size={13} />
              </button>

              {showSystemInfo && (
                <div className="system-popover glass-panel" role="dialog" aria-label="Backend status">
                  <div className="popover-head">
                    <span className="popover-title">Backend Status</span>
                    <button
                      type="button"
                      className="popover-refresh"
                      onClick={onRefreshHealth}
                      title="Refresh status"
                      aria-label="Refresh backend status"
                    >
                      <RefreshIcon size={13} />
                    </button>
                  </div>
                  {health ? (
                    <div className="popover-grid">
                      <div className="popover-row">
                        <span>Engine</span>
                        <strong>{engineLabel}</strong>
                      </div>
                      <div className="popover-row">
                        <span>Policy RAG</span>
                        <strong>{ragLabel}</strong>
                      </div>
                      <div className="popover-row">
                        <span>Customers</span>
                        <strong>{health.data?.customers?.toLocaleString() ?? "—"}</strong>
                      </div>
                      <div className="popover-row">
                        <span>Products</span>
                        <strong>{health.data?.products?.toLocaleString() ?? "—"}</strong>
                      </div>
                      <div className="popover-row">
                        <span>Orders</span>
                        <strong>{health.data?.orders?.toLocaleString() ?? "—"}</strong>
                      </div>
                    </div>
                  ) : (
                    <p className="popover-offline">Unable to reach FastAPI `/health`.</p>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="topbar-right">
            {workspaceMode === "chat" && activeSession && (
              <button
                type="button"
                className={`clear-btn ${confirmDelete ? "is-confirming" : ""}`}
                onClick={handleDeleteCurrentSession}
                disabled={isStreaming || Boolean(deletingSessionId)}
                title={
                  confirmDelete
                    ? "Click again to delete this conversation"
                    : "Delete conversation"
                }
              >
                <TrashIcon size={14} />
                <span className="clear-label">
                  {deletingSessionId === activeSessionId
                    ? "Deleting…"
                    : confirmDelete
                      ? "Confirm?"
                      : "Delete"}
                </span>
              </button>
            )}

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
        </header>

        {workspaceMode === "chat" && (
          <>
            <main className="gpt-scroll-area">
              <div className="gpt-thread-container">
                {loadingHistory ? (
                  <div className="loading-state">
                    <div className="loading-card glass-panel">
                      <span className="pulse-dot" />
                      <span>Restoring conversation history…</span>
                    </div>
                  </div>
                ) : messages.length === 0 && !isStreaming ? (
                  <section className="gpt-empty-state">
                    <div className="welcome-emblem glass-panel">
                      <NorthstarLogo size={24} />
                    </div>
                    <h1 className="welcome-title">What can I help with?</h1>
                    <p className="welcome-subtitle">
                      Routed through specialized LangGraph support agents for orders,
                      products, returns, rewards, and semantic, keyword, or hybrid RAG store policies.
                    </p>

                    <div className="starter-pills">
                      {STARTER_PROMPTS.map((item) => (
                        <button
                          key={item.intent}
                          type="button"
                          className="starter-pill-card glass-panel"
                          onClick={() => submitText(item.prompt)}
                        >
                          <span className="starter-icon">
                            <IntentIcon intent={item.intent} size={14} />
                          </span>
                          <div className="starter-pill-copy">
                            <span className="starter-category">{item.title}</span>
                            <span className="starter-prompt">{item.prompt}</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                ) : (
                  <div className="gpt-message-list" aria-live="polite">
                    {messages.map((item) => (
                      <article key={item.id} className="gpt-turn">
                        <div className="gpt-user-row">
                          <div className="gpt-user-bubble">{item.question}</div>
                        </div>

                        {item.answer !== null && item.answer !== undefined && (
                          <div className="gpt-assistant-row">
                            <div className="gpt-assistant-avatar glass-panel" aria-hidden="true">
                              <NorthstarLogo size={14} />
                            </div>

                            <div className="gpt-assistant-content glass-panel">
                              <div className="gpt-assistant-body">{item.answer}</div>
                              <SourceBadges sources={item.sources} />

                              <div className="gpt-assistant-footer">
                                <span className="intent-badge">
                                  <IntentIcon intent={item.intent} size={11} />
                                  <span>{INTENT_LABELS[item.intent] || item.intent || "Support"}</span>
                                </span>
                                {item.llm_mode && (
                                  <span className="mode-badge">
                                    {item.llm_mode === "local-demo" ? "Local Demo" : item.llm_mode}
                                  </span>
                                )}
                                <span className="time-label">{formatTime(item.created_at)}</span>

                                <button
                                  type="button"
                                  className="copy-btn"
                                  onClick={() => handleCopy(item.id, item.answer)}
                                  aria-label="Copy response"
                                >
                                  {copiedId === item.id ? (
                                    <>
                                      <CheckIcon size={12} />
                                      <span>Copied</span>
                                    </>
                                  ) : (
                                    <>
                                      <CopyIcon size={12} />
                                      <span>Copy</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </article>
                    ))}

                    {isStreaming && streamingProgress && (
                      <div className="gpt-assistant-row">
                        <div className="gpt-assistant-avatar glass-panel" aria-hidden="true">
                          <NorthstarLogo size={14} />
                        </div>
                        <AgentProgressBar progress={streamingProgress} />
                      </div>
                    )}
                  </div>
                )}

                {error && (
                  <div className="chat-error glass-panel" role="alert">
                    <span>{error}</span>
                    <button
                      type="button"
                      className="dismiss-error-btn"
                      onClick={onDismissError}
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                <div ref={endRef} className="scroll-anchor" />
              </div>
            </main>

            <footer className="gpt-composer-dock">
              <div className="gpt-composer-inner">
                <form
                  className="composer-box glass-panel"
                  onSubmit={(event) => {
                    event.preventDefault();
                    submitText(draft);
                  }}
                >
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    maxLength={2000}
                    className="composer-input"
                    placeholder="Message Northstar Care…"
                    value={draft}
                    onChange={handleDraftChange}
                    onKeyDown={handleKeyDown}
                    disabled={isStreaming}
                    aria-label="Message Northstar Care"
                  />

                  <div className="composer-controls">
                    {draft.length > 1500 && (
                      <span className="char-counter">{remainingChars}</span>
                    )}
                    <button
                      type="submit"
                      className="send-btn"
                      disabled={!draft.trim() || isStreaming}
                      aria-label="Send message"
                      title="Send message"
                    >
                      <ArrowUpIcon size={16} />
                    </button>
                  </div>
                </form>

                <p className="composer-hint">
                  Northstar Care can check orders, products, returns, and policies · Enter to send
                </p>
              </div>
            </footer>
          </>
        )}

        {workspaceMode === "agents" && (
          <main className="admin-scroll-area">
            <div className="admin-container">
              <section className="admin-section">
                <div className="admin-section-head">
                  <div>
                    <h1 className="admin-title">Agent Workspace</h1>
                    <p className="admin-subtitle">
                      Call any of the five specialized LangGraph agents directly and inspect retrieved context and RAG sources ({ragLabel}).
                    </p>
                  </div>
                </div>

                <div className="agent-selector-grid">
                  {displayAgents.map((agent) => {
                    const active = selectedAgent === agent.id;
                    return (
                      <button
                        key={agent.id}
                        type="button"
                        className={`agent-select-card glass-panel ${active ? "is-selected" : ""}`}
                        onClick={() => {
                          setSelectedAgent(agent.id);
                          setAgentQuestion(AGENT_SAMPLE_QUESTIONS[agent.id] || "");
                          setAgentResult(null);
                          setAgentError("");
                        }}
                      >
                        <span className="starter-icon">
                          <IntentIcon intent={agent.id} size={15} />
                        </span>
                        <div className="starter-pill-copy">
                          <span className="starter-category">{agent.name}</span>
                          <span className="starter-prompt">{agent.endpoint}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <form className="admin-card glass-panel agent-query-card" onSubmit={handleRunAgent}>
                  <label className="field-group">
                    <span className="field-label">
                      Question for {displayAgents.find((a) => a.id === selectedAgent)?.name || selectedAgent}
                    </span>
                    <div className="agent-input-row">
                      <input
                        type="text"
                        className="glass-input"
                        maxLength={2000}
                        placeholder="Ask this specialist directly…"
                        value={agentQuestion}
                        onChange={(e) => setAgentQuestion(e.target.value)}
                        disabled={runningAgent}
                      />
                      <button
                        type="submit"
                        className="primary-pill-btn agent-run-btn"
                        disabled={!agentQuestion.trim() || runningAgent}
                      >
                        {runningAgent ? "Running…" : "Run agent"}
                      </button>
                    </div>
                  </label>
                </form>

                {agentError && (
                  <div className="chat-error glass-panel" role="alert">
                    <span>{agentError}</span>
                    <button
                      type="button"
                      className="dismiss-error-btn"
                      onClick={() => setAgentError("")}
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {agentResult && (
                  <div className="agent-result-stack">
                    <div className="admin-card glass-panel">
                      <div className="admin-card-head">
                        <h2 className="admin-card-title">Specialist Response</h2>
                        <div className="topbar-left">
                          <span className="intent-badge">
                            <IntentIcon intent={agentResult.agent} size={11} />
                            <span>{agentResult.agent}</span>
                          </span>
                          <span className="mode-badge">
                            {agentResult.llm_mode === "local-demo"
                              ? "Local Demo"
                              : agentResult.llm_mode}
                          </span>
                        </div>
                      </div>
                      <div className="gpt-assistant-body">{agentResult.answer}</div>
                    </div>

                    <div className="admin-two-col">
                      <div className="admin-card glass-panel">
                        <h2 className="admin-card-title">Retrieved Context</h2>
                        <p className="agent-context-box">{agentResult.context}</p>
                      </div>

                      <div className="admin-card glass-panel">
                        <h2 className="admin-card-title">Sources & Citations</h2>
                        {agentResult.sources?.length ? (
                          <div className="activity-list">
                            {agentResult.sources.map((src, idx) => (
                              <div
                                key={`${src.type || "src"}-${src.id || idx}`}
                                className="activity-row"
                              >
                                <div className="activity-top">
                                  <span className="activity-email">{src.title}</span>
                                  <span className="intent-badge">{src.type}</span>
                                  {typeof src.score === "number" && (
                                    <span className="time-label">
                                      score {src.score.toFixed(4)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="admin-empty-copy">
                            No external source citations returned for this query.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>
            </div>
          </main>
        )}

        {workspaceMode === "overview" && (
          <main className="admin-scroll-area">
            <div className="admin-container">
              <section className="admin-section">
                <div className="admin-section-head">
                  <div>
                    <h1 className="admin-title">Workspace Overview</h1>
                    <p className="admin-subtitle">
                      Northstar Customer Care — seven-node LangGraph support architecture with session memory and selectable semantic, keyword, or hybrid RAG.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="clear-btn"
                    onClick={onRefreshHealth}
                  >
                    <RefreshIcon size={13} />
                    <span>Refresh</span>
                  </button>
                </div>

                <div className="kpi-grid">
                  <div className="kpi-card glass-panel">
                    <span className="kpi-label">Inference & RAG</span>
                    <strong className="kpi-value kpi-value-sm">{engineLabel}</strong>
                    <span className="kpi-meta">
                      {ragLabel} · {health?.llm_mode || "offline"}
                    </span>
                  </div>
                  <div className="kpi-card glass-panel">
                    <span className="kpi-label">Orders Indexed</span>
                    <strong className="kpi-value">
                      {health?.data?.orders?.toLocaleString() ?? "—"}
                    </strong>
                    <span className="kpi-meta">
                      {health?.data?.order_items?.toLocaleString() ?? "—"} line items
                    </span>
                  </div>
                  <div className="kpi-card glass-panel">
                    <span className="kpi-label">Product Catalog</span>
                    <strong className="kpi-value">
                      {health?.data?.products?.toLocaleString() ?? "—"}
                    </strong>
                    <span className="kpi-meta">Live SQLite inventory</span>
                  </div>
                  <div className="kpi-card glass-panel">
                    <span className="kpi-label">Your Sessions</span>
                    <strong className="kpi-value">{sessions.length}</strong>
                    <span className="kpi-meta">
                      Customer directory: {health?.data?.customers?.toLocaleString() ?? "—"}
                    </span>
                  </div>
                </div>

                <div className="admin-two-col">
                  <div className="admin-card glass-panel">
                    <h2 className="admin-card-title">Five Specialist Agents</h2>
                    <div className="activity-list">
                      {displayAgents.map((agent) => (
                        <div key={agent.id} className="activity-row">
                          <div className="activity-top">
                            <IntentIcon intent={agent.id} size={13} />
                            <span className="activity-email">{agent.name}</span>
                            <span className="time-label">{agent.endpoint}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="admin-card glass-panel">
                    <h2 className="admin-card-title">Quick Launch</h2>
                    <p className="admin-subtitle" style={{ marginBottom: 16 }}>
                      Start a new streamed LangGraph conversation or test an individual specialist endpoint directly.
                      {health?.embedding_model ? ` Embeddings: ${health.embedding_model}.` : ""}
                    </p>
                    <div className="overview-actions">
                      <button
                        type="button"
                        className="primary-pill-btn"
                        style={{ padding: "0 20px", marginTop: 0 }}
                        onClick={handleNewChatClick}
                      >
                        Open Support Chat
                      </button>
                      <button
                        type="button"
                        className="clear-btn"
                        style={{ height: 44, padding: "0 18px" }}
                        onClick={() => switchMode("agents")}
                      >
                        Open Agent Workspace
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </main>
        )}
      </div>
    </div>
  );
}
