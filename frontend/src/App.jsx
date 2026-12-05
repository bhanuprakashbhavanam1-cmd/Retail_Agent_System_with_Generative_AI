import React, { useCallback, useEffect, useState } from "react";
import {
  ApiError,
  clearChatHistory,
  fetchChatHistory,
  fetchCurrentUser,
  fetchHealth,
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

  const [messages, setMessages] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [clearingHistory, setClearingHistory] = useState(false);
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
    setMessages([]);
    setStreamingProgress(null);
    setIsStreaming(false);
    setChatError("");
    setSessionNotice(notice);
  }, []);

  const loadHistory = useCallback(
    async (activeToken) => {
      setLoadingHistory(true);
      try {
        const data = await fetchChatHistory(activeToken);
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
          setChatError(err?.message || "Could not load conversation history.");
        }
      } finally {
        setLoadingHistory(false);
      }
    },
    [clearSession]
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
        await loadHistory(token);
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
  }, [token, loadHistory, clearSession]);

  async function handleLogin(email, password) {
    const result = await loginRequest(email, password);
    localStorage.setItem(TOKEN_STORAGE_KEY, result.access_token);
    setSessionNotice("");
    setChatError("");
    setUser(result.user);
    setToken(result.access_token);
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

      setMessages((prev) =>
        prev.map((item) =>
          item.id === tempId
            ? {
                ...item,
                answer: finalEvent.answer,
                intent: finalEvent.intent,
                llm_mode: finalEvent.llm_mode,
                created_at: new Date().toISOString(),
              }
            : item
        )
      );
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

  async function handleClearHistory() {
    if (!token || isStreaming || clearingHistory) return;
    setChatError("");
    setClearingHistory(true);
    try {
      await clearChatHistory(token);
      setMessages([]);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSession("Your session expired. Please sign in again.");
        return;
      }
      setChatError(err?.message || "Could not clear conversation history.");
    } finally {
      setClearingHistory(false);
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
            chatMessages={messages}
            streamingProgress={streamingProgress}
            isStreaming={isStreaming}
            chatError={chatError}
            onSendMessage={handleSendMessage}
            onClearHistory={handleClearHistory}
            clearingHistory={clearingHistory}
            onDismissChatError={() => setChatError("")}
          />
        ) : (
          <ChatView
            user={user}
            messages={messages}
            loadingHistory={loadingHistory}
            clearingHistory={clearingHistory}
            streamingProgress={streamingProgress}
            isStreaming={isStreaming}
            error={chatError}
            onSendMessage={handleSendMessage}
            onClearHistory={handleClearHistory}
            onDismissError={() => setChatError("")}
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
