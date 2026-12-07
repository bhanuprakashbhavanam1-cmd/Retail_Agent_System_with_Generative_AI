import React, { useEffect, useRef, useState } from "react";
import { AgentProgressBar } from "./AgentProgressBar";
import {
  ArrowUpIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  IntentIcon,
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

const INTENT_LABELS = {
  order: "Order",
  product: "Product",
  returns: "Returns",
  loyalty: "Loyalty",
  policy: "Policy",
};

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

export function ChatView({
  user,
  messages,
  loadingHistory,
  clearingHistory,
  streamingProgress,
  isStreaming,
  error,
  onSendMessage,
  onClearHistory,
  onDismissError,
  onSignOut,
  health,
  onRefreshHealth,
  theme,
  onToggleTheme,
}) {
  const [draft, setDraft] = useState("");
  const [copiedId, setCopiedId] = useState(null);
  const [showSystemInfo, setShowSystemInfo] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth > 860 : true
  );
  const [isNewChatView, setIsNewChatView] = useState(false);
  const [newChatStartIndex, setNewChatStartIndex] = useState(0);

  const endRef = useRef(null);
  const textareaRef = useRef(null);
  const popoverRef = useRef(null);
  const turnRefs = useRef({});

  const visibleMessages = isNewChatView
    ? messages.slice(newChatStartIndex)
    : messages;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [visibleMessages.length, isStreaming, streamingProgress?.completedAgents?.length]);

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
    if (!confirmClear) return;
    const timer = setTimeout(() => setConfirmClear(false), 3000);
    return () => clearTimeout(timer);
  }, [confirmClear]);

  useEffect(() => {
    if (messages.length === 0) {
      setConfirmClear(false);
      setIsNewChatView(false);
      setNewChatStartIndex(0);
    }
  }, [messages.length]);

  function handleNewChat() {
    if (isStreaming) return;
    setIsNewChatView(true);
    setNewChatStartIndex(messages.length);
    textareaRef.current?.focus();
    if (window.innerWidth <= 860) {
      setSidebarOpen(false);
    }
  }

  function handleSelectHistoryItem(turnId) {
    setIsNewChatView(false);
    setNewChatStartIndex(0);
    if (window.innerWidth <= 860) {
      setSidebarOpen(false);
    }
    requestAnimationFrame(() => {
      turnRefs.current[turnId]?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
  }

  async function handleClearClick() {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setConfirmClear(false);
    await onClearHistory?.();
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

  const remainingChars = 2000 - draft.length;
  const recentHistory = [...messages].reverse();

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

        <div className="sidebar-actions">
          <button
            type="button"
            className="new-chat-btn glass-panel"
            onClick={handleNewChat}
            disabled={isStreaming}
          >
            <PlusIcon size={15} />
            <span>New chat</span>
          </button>
        </div>

        <div className="sidebar-section-head">
          <span>History</span>
          {messages.length > 0 && (
            <button
              type="button"
              className={`sidebar-clear-link ${confirmClear ? "is-confirming" : ""}`}
              onClick={handleClearClick}
              disabled={isStreaming || clearingHistory}
              title={confirmClear ? "Click again to confirm clearing history" : "Clear saved history"}
            >
              <TrashIcon size={12} />
              <span>
                {clearingHistory ? "Clearing…" : confirmClear ? "Confirm?" : "Clear"}
              </span>
            </button>
          )}
        </div>

        <nav className="sidebar-history" aria-label="Saved inquiries">
          {loadingHistory ? (
            <div className="sidebar-empty">Loading history…</div>
          ) : recentHistory.length === 0 ? (
            <div className="sidebar-empty">
              No saved inquiries yet. Ask a question to start.
            </div>
          ) : (
            recentHistory.map((item) => (
              <button
                key={item.id}
                type="button"
                className="history-item"
                onClick={() => handleSelectHistoryItem(item.id)}
                title={item.question}
              >
                <MessageSquareIcon size={13} />
                <span className="history-item-text">{item.question}</span>
              </button>
            ))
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
                  onClick={handleNewChat}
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
                <span className="model-selector-sub">
                  {health
                    ? health.llm_mode === "gemini"
                      ? health.gemini_model
                      : "local-demo"
                    : "offline"}
                </span>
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
                        <strong>
                          {health.llm_mode === "gemini" ? health.gemini_model : "local-demo"}
                        </strong>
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
            {visibleMessages.length > 0 && (
              <button
                type="button"
                className={`clear-btn ${confirmClear ? "is-confirming" : ""}`}
                onClick={handleClearClick}
                disabled={isStreaming || clearingHistory}
                title={confirmClear ? "Click again to clear all saved history" : "Clear chat history"}
              >
                <TrashIcon size={14} />
                <span className="clear-label">
                  {clearingHistory ? "Clearing…" : confirmClear ? "Confirm?" : "Clear"}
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

        <main className="gpt-scroll-area">
          <div className="gpt-thread-container">
            {loadingHistory ? (
              <div className="loading-state">
                <div className="loading-card glass-panel">
                  <span className="pulse-dot" />
                  <span>Restoring conversation history…</span>
                </div>
              </div>
            ) : visibleMessages.length === 0 && !isStreaming ? (
              <section className="gpt-empty-state">
                <div className="welcome-emblem glass-panel">
                  <NorthstarLogo size={24} />
                </div>
                <h1 className="welcome-title">What can I help with?</h1>
                <p className="welcome-subtitle">
                  Routed through specialized LangGraph support agents for orders,
                  products, returns, rewards, and store policies.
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
                {visibleMessages.map((item) => (
                  <article
                    key={item.id}
                    ref={(el) => {
                      if (el) turnRefs.current[item.id] = el;
                    }}
                    className="gpt-turn"
                  >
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
      </div>
    </div>
  );
}
