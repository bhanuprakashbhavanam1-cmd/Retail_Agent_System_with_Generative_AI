import React, { useCallback, useEffect, useState } from "react";
import {
  ApiError,
  deleteSession,
  fetchCurrentUser,
  fetchHealth,
  fetchSessionMessages,
  fetchSessions,
  loginRequest,
  streamChatMessage,
} from "./api";
import { AdminWorkspace } from "./components/AdminWorkspace";
import { ChatView } from "./components/ChatView";
import { LoginView } from "./components/LoginView";

const TOKEN_STORAGE_KEY = "northstar_access_token";
const THEME_STORAGE_KEY = "northstar_theme";

export function App() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY) || "");
  const [user, setUser] = useState(null);
  const [bootstrapping, setBootstrapping] = useState(() =>
    Boolean(localStorage.getItem(TOKEN_STORAGE_KEY))
  );
  const [sessionNotice, setSessionNotice] = useState("");

  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === "dark" ? "dark" : "light";
  });

  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState("");

  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [deletingSessionId, setDeletingSessionId] = useState(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingProgress, setStreamingProgress] = useState(null);
  const [chatError, setChatError] = useState("");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_STORAGE_KEY, theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute("content", theme === "dark" ? "#050507" : "#f5f5f7");
    }
  }, [theme]);

  const loadHealth = useCallback(async () => {
    try {
      const data = await fetchHealth();
      setHealth(data);
      setHealthError("");
    } catch {
      setHealth(null);
      setHealthError("Backend offline — start FastAPI on port 8000");
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  const clearSession = useCallback((notice = "") => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken("");
    setUser(null);
    setSessions([]);
    setActiveSessionId(null);
    setMessages([]);
    setStreamingProgress(null);
    setIsStreaming(false);
    setChatError("");
    setSessionNotice(notice);
  }, []);

  const loadSessionMessages = useCallback(
    async (activeToken, sessionId) => {
      if (!sessionId) {
        setMessages([]);
        return;
      }
      setLoadingHistory(true);
      try {
        const data = await fetchSessionMessages(activeToken, sessionId);
        const formatted = (data.messages || []).map((msg, idx) => ({
          id: `${msg.created_at || "hist"}-${idx}`,
          question: msg.question,
          answer: msg.answer,
          intent: msg.intent,
          created_at: msg.created_at,
        }));
        setMessages(formatted);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          clearSession("Your session expired. Please sign in again.");
        } else {
          setChatError(err?.message || "Could not load conversation messages.");
        }
      } finally {
        setLoadingHistory(false);
      }
    },
    [clearSession]
  );

  const loadSessions = useCallback(
    async (activeToken, preferredSessionId = undefined) => {
      setLoadingSessions(true);
      try {
        const data = await fetchSessions(activeToken);
        const list = data.sessions || [];
        setSessions(list);
        if (preferredSessionId !== undefined) {
          return list;
        }
        if (list.length > 0) {
          const initialId = list[0].session_id;
          setActiveSessionId(initialId);
          await loadSessionMessages(activeToken, initialId);
        } else {
          setActiveSessionId(null);
          setMessages([]);
        }
        return list;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          clearSession("Your session expired. Please sign in again.");
        } else {
          setChatError(err?.message || "Could not load conversations.");
        }
        return [];
      } finally {
        setLoadingSessions(false);
      }
    },
    [clearSession, loadSessionMessages]
  );

  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      if (!token) {
        setBootstrapping(false);
        return;
      }

      try {
        const profile = await fetchCurrentUser(token);
        if (cancelled) return;
        setUser(profile);
        await loadSessions(token);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          clearSession("Your previous session expired. Please sign in again.");
        } else {
          clearSession("Unable to verify session with backend.");
        }
      } finally {
        if (!cancelled) {
          setBootstrapping(false);
        }
      }
    }

    restoreSession();
    return () => {
      cancelled = true;
    };
  }, [token, loadSessions, clearSession]);

  async function handleLogin(email, password) {
    const result = await loginRequest(email, password);
    localStorage.setItem(TOKEN_STORAGE_KEY, result.access_token);
    setSessionNotice("");
    setChatError("");
    setUser(result.user);
    setToken(result.access_token);
  }

  function handleNewChat() {
    if (isStreaming) return;
    setChatError("");
    setActiveSessionId(null);
    setMessages([]);
  }

  async function handleSelectSession(sessionId) {
    if (!token || isStreaming || sessionId === activeSessionId) return;
    setChatError("");
    setActiveSessionId(sessionId);
    await loadSessionMessages(token, sessionId);
  }

  async function handleDeleteSession(sessionId) {
    if (!token || !sessionId || isStreaming || deletingSessionId) return;
    setChatError("");
    setDeletingSessionId(sessionId);
    try {
      await deleteSession(token, sessionId);
      const remaining = sessions.filter((s) => s.session_id !== sessionId);
      setSessions(remaining);
      if (activeSessionId === sessionId) {
        if (remaining.length > 0) {
          const nextId = remaining[0].session_id;
          setActiveSessionId(nextId);
          await loadSessionMessages(token, nextId);
        } else {
          setActiveSessionId(null);
          setMessages([]);
        }
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSession("Your session expired. Please sign in again.");
        return;
      }
      setChatError(err?.message || "Could not delete conversation.");
    } finally {
      setDeletingSessionId(null);
    }
  }

  async function handleSendMessage(questionText) {
    if (!token || isStreaming) return;

    setChatError("");
    const tempId = `turn-${Date.now()}`;
    const optimisticTurn = {
      id: tempId,
      question: questionText,
      answer: null,
      intent: "",
      sources: [],
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticTurn]);
    setIsStreaming(true);
    setStreamingProgress({
      completedAgents: [],
      intent: "",
      specialistLabel: "",
      specialistDone: false,
    });

    try {
      const finalEvent = await streamChatMessage(token, questionText, {
        sessionId: activeSessionId,
        onProgress: (event) => {
          setStreamingProgress((prev) => {
            const completed = new Set(prev?.completedAgents || []);
            completed.add(event.agent);
            const isSpecialist =
              event.agent !== "intent_agent" && event.agent !== "response_agent";

            return {
              completedAgents: Array.from(completed),
              intent: event.intent || prev?.intent || "",
              specialistLabel: isSpecialist
                ? event.label
                : prev?.specialistLabel || "",
              specialistDone: Boolean(prev?.specialistDone || isSpecialist),
            };
          });
        },
      });

      const resolvedSessionId = finalEvent.session_id || activeSessionId;
      if (resolvedSessionId) {
        setActiveSessionId(resolvedSessionId);
      }

      setMessages((prev) =>
        prev.map((item) =>
          item.id === tempId
            ? {
                ...item,
                answer: finalEvent.answer,
                intent: finalEvent.intent,
                llm_mode: finalEvent.llm_mode,
                sources: finalEvent.sources || [],
                agent: finalEvent.agent,
                created_at: new Date().toISOString(),
              }
            : item
        )
      );

      // Refresh sessions so new or renamed session appears in sidebar
      const freshSessions = await fetchSessions(token);
      setSessions(freshSessions.sessions || []);
    } catch (err) {
      setMessages((prev) => prev.filter((item) => item.id !== tempId));

      if (err instanceof ApiError && err.status === 401) {
        clearSession("Your session expired. Please sign in again.");
        return;
      }
      setChatError(err?.message || "Something went wrong while contacting support.");
    } finally {
      setIsStreaming(false);
      setStreamingProgress(null);
    }
  }

  function toggleTheme() {
    setTheme((prev) => (prev === "light" ? "dark" : "light"));
  }

  if (bootstrapping) {
    return (
      <div className="app-stage">
        <div className="ambient-backdrop" aria-hidden="true" />
        <div className="splash-screen">
          <div className="splash-card glass-panel">
            <span className="pulse-dot" />
            <span>Restoring Northstar session…</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-stage">
      <div className="ambient-backdrop" aria-hidden="true" />
      {user ? (
        user.role === "admin" ? (
          <AdminWorkspace
            token={token}
            user={user}
            health={health}
            onRefreshHealth={loadHealth}
            theme={theme}
            onToggleTheme={toggleTheme}
            onSignOut={() => clearSession("")}
            onSessionExpired={(msg) => clearSession(msg)}
            activeSessionId={activeSessionId}
            chatMessages={messages}
            streamingProgress={streamingProgress}
            isStreaming={isStreaming}
            chatError={chatError}
            onSendMessage={handleSendMessage}
            onDeleteSession={handleDeleteSession}
            deletingSessionId={deletingSessionId}
            onDismissChatError={() => setChatError("")}
          />
        ) : (
          <ChatView
            token={token}
            user={user}
            sessions={sessions}
            activeSessionId={activeSessionId}
            messages={messages}
            loadingSessions={loadingSessions}
            loadingHistory={loadingHistory}
            deletingSessionId={deletingSessionId}
            streamingProgress={streamingProgress}
            isStreaming={isStreaming}
            error={chatError}
            onSelectSession={handleSelectSession}
            onNewChat={handleNewChat}
            onDeleteSession={handleDeleteSession}
            onSendMessage={handleSendMessage}
            onDismissError={() => setChatError("")}
            onSessionExpired={(msg) => clearSession(msg)}
            onSignOut={() => clearSession("")}
            health={health}
            onRefreshHealth={loadHealth}
            theme={theme}
            onToggleTheme={toggleTheme}
          />
        )
      ) : (
        <LoginView
          onLogin={handleLogin}
          health={health}
          healthError={healthError}
          theme={theme}
          onToggleTheme={toggleTheme}
          sessionNotice={sessionNotice}
        />
      )}
    </div>
  );
}

export default App;
