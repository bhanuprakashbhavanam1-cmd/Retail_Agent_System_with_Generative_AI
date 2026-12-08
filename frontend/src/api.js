const API_BASE = (import.meta.env.VITE_API_BASE || "/api").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function parseErrorDetail(response) {
  try {
    const data = await response.json();
    if (typeof data?.detail === "string" && data.detail.trim()) {
      return data.detail;
    }
    if (Array.isArray(data?.detail) && data.detail.length > 0) {
      return data.detail.map((item) => item.msg || String(item)).join(" ");
    }
  } catch {
    // Ignore non-JSON error bodies
  }
  return `Request failed (${response.status})`;
}

async function authRequest(token, path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  if (!response.ok) {
    throw new ApiError(await parseErrorDetail(response), response.status);
  }
  return response.json();
}

export async function fetchHealth() {
  const response = await fetch(`${API_BASE}/health`);
  if (!response.ok) {
    throw new ApiError(await parseErrorDetail(response), response.status);
  }
  return response.json();
}

export async function loginRequest(email, password) {
  const response = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) {
    throw new ApiError(await parseErrorDetail(response), response.status);
  }
  return response.json();
}

export function fetchCurrentUser(token) {
  return authRequest(token, "/auth/me");
}

export function fetchSessions(token) {
  return authRequest(token, "/chat/sessions");
}

export function createSession(token, title = "New conversation") {
  return authRequest(token, "/chat/sessions", {
    method: "POST",
    body: JSON.stringify({ title }),
  });
}

export function fetchSessionMessages(token, sessionId) {
  return authRequest(token, `/chat/sessions/${encodeURIComponent(sessionId)}/messages`);
}

export function deleteSession(token, sessionId) {
  return authRequest(token, `/chat/sessions/${encodeURIComponent(sessionId)}`, {
    method: "DELETE",
  });
}

export function fetchChatHistory(token, sessionId = null) {
  const query = sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : "";
  return authRequest(token, `/chat/history${query}`);
}

export function fetchAgents(token) {
  return authRequest(token, "/agents");
}

export function runSpecialistAgent(token, agentId, question) {
  return authRequest(token, `/agents/${encodeURIComponent(agentId)}`, {
    method: "POST",
    body: JSON.stringify({ question }),
  });
}

export function fetchAdminOverview(token) {
  return authRequest(token, "/admin/overview");
}

export function fetchAdminOrders(token, { search = "", status = "", limit = 25, offset = 0 } = {}) {
  const params = new URLSearchParams({
    search,
    status,
    limit: String(limit),
    offset: String(offset),
  });
  return authRequest(token, `/admin/orders?${params.toString()}`);
}

export function updateAdminOrderStatus(token, orderId, status) {
  return authRequest(token, `/admin/orders/${orderId}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function fetchAdminProducts(token, { search = "", category = "", limit = 25, offset = 0 } = {}) {
  const params = new URLSearchParams({
    search,
    category,
    limit: String(limit),
    offset: String(offset),
  });
  return authRequest(token, `/admin/products?${params.toString()}`);
}

export function updateAdminProduct(token, productId, payload) {
  return authRequest(token, `/admin/products/${productId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function fetchAdminCustomers(token, { search = "", limit = 25, offset = 0 } = {}) {
  const params = new URLSearchParams({
    search,
    limit: String(limit),
    offset: String(offset),
  });
  return authRequest(token, `/admin/customers?${params.toString()}`);
}

export function fetchAdminConversations(token, { search = "", limit = 50 } = {}) {
  const params = new URLSearchParams({
    search,
    limit: String(limit),
  });
  return authRequest(token, `/admin/conversations?${params.toString()}`);
}

export function updateAdminPolicy(token, topic, details) {
  return authRequest(token, `/admin/policies/${encodeURIComponent(topic)}`, {
    method: "PUT",
    body: JSON.stringify({ details }),
  });
}

export async function streamChatMessage(
  token,
  message,
  { sessionId = null, onProgress, onAnswer, signal } = {}
) {
  const body = sessionId ? { message, session_id: sessionId } : { message };
  const response = await fetch(`${API_BASE}/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    throw new ApiError(await parseErrorDetail(response), response.status);
  }

  if (!response.body) {
    throw new ApiError("Streaming is not supported by this browser.", 500);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let finalAnswer = null;

  const processFrame = (rawFrame) => {
    const lines = rawFrame
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart());

    if (lines.length === 0) return;

    const payloadText = lines.join("\n");
    const event = JSON.parse(payloadText);

    if (event.type === "progress") {
      onProgress?.(event);
    } else if (event.type === "answer") {
      finalAnswer = event;
      onAnswer?.(event);
    } else if (event.type === "error") {
      throw new ApiError(event.detail || "Unable to generate response.", 502);
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = frames.pop() ?? "";

    for (const frame of frames) {
      if (frame.trim()) {
        processFrame(frame);
      }
    }
  }

  if (buffer.trim()) {
    processFrame(buffer);
  }

  if (!finalAnswer) {
    throw new ApiError("Stream ended before a final answer was received.", 502);
  }

  return finalAnswer;
}
