import React from "react";
import { ChatIcon, AgentsIcon } from "./Icons";

const SPECIALIST_CARDS = [
  {
    id: "order",
    title: "Order specialist",
    description:
      "Customer-scoped order lookup by order ID or latest order, returning status, date, and total.",
    sample: "Where is my latest order?",
  },
  {
    id: "product",
    title: "Product specialist",
    description:
      "Matches product names and categories across 1,000 catalog items with live price and stock.",
    sample: "Show me cotton shirts or trail running shoes",
  },
  {
    id: "returns",
    title: "Returns specialist",
    description:
      "Retrieves return and refund policies via configurable semantic, keyword, or hybrid RAG.",
    sample: "How do I return an item and get a refund?",
  },
  {
    id: "loyalty",
    title: "Loyalty specialist",
    description:
      "Provides verified loyalty capability disclosure without inventing unsupported points balances.",
    sample: "How many rewards points do I have?",
  },
  {
    id: "policy",
    title: "Store policy specialist (RAG)",
    description:
      "Retrieves shipping, payment, returns, refunds, and contact policies with relevance scores.",
    sample: "How long does standard shipping take?",
  },
];

export default function OverviewView({
  user,
  health,
  sessions,
  onOpenChat,
  onOpenAgent,
  onSelectSession,
  onAskInChat,
}) {
  const counts = health?.data || {};
  const llmLabel =
    health?.llm_mode === "openai"
      ? `openai:${health.openai_model || "gpt-4o-mini"}`
      : health?.llm_mode || "local-demo";

  return (
    <div className="page-scroll">
      <div className="page-container">
        <div className="page-header">
          <div>
            <h1 className="page-title">Support workspace overview</h1>
            <p className="page-subtitle">
              Signed in as <strong>{user.email}</strong> ({user.role}) — routed
              through the 7-node LangGraph retail support pipeline.
            </p>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <span className="badge badge-accent">
              API: {health?.status === "ok" ? "Connected" : "Checking"}
            </span>
            <span className="badge badge-info badge-mono">{llmLabel}</span>
          </div>
        </div>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">Customers</div>
            <div className="stat-value">
              {(counts.customers ?? 1000).toLocaleString()}
            </div>
            <div className="stat-note">Scoped demo accounts</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Products</div>
            <div className="stat-value">
              {(counts.products ?? 1000).toLocaleString()}
            </div>
            <div className="stat-note">Searchable retail catalog</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Orders</div>
            <div className="stat-value">
              {(counts.orders ?? 1000).toLocaleString()}
            </div>
            <div className="stat-note">
              {(counts.order_items ?? 1000).toLocaleString()} order line items
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Conversations</div>
            <div className="stat-value">{sessions.length}</div>
            <div className="stat-note">Saved for {user.email}</div>
          </div>
        </div>

        <div className="overview-grid">
          <div className="card">
            <h2 className="card-title">Seven-node LangGraph flow</h2>
            <p className="card-muted">
              Each chat message runs three nodes: intent classification, one
              grounded specialist lookup, and the response writer.
            </p>
            <div className="pipeline-steps">
              <div className="pipeline-step">
                <span className="pipeline-num">1</span>
                <div>
                  <strong>intent_agent — Intent router</strong>
                  <span>
                    Prioritizes returns, order, product, loyalty, then falls
                    back to store policy.
                  </span>
                </div>
              </div>
              <div className="pipeline-step">
                <span className="pipeline-num">2</span>
                <div>
                  <strong>Selected specialist node (1 of 5)</strong>
                  <span>
                    Queries customer-scoped SQLite tables or policy RAG
                    (semantic, keyword, or hybrid).
                  </span>
                </div>
              </div>
              <div className="pipeline-step">
                <span className="pipeline-num">3</span>
                <div>
                  <strong>response_agent — Response writer</strong>
                  <span>
                    Uses OpenAI when configured or returns a grounded local-demo
                    knowledge response.
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <h2 className="card-title">Recent conversations</h2>
            <p className="card-muted">
              Select a saved thread to resume or launch a new support chat.
            </p>
            {sessions.length === 0 ? (
              <div style={{ marginTop: "14px" }}>
                <p className="card-muted">No saved conversations yet.</p>
              </div>
            ) : (
              <div className="pipeline-steps">
                {sessions.slice(0, 4).map((session) => (
                  <button
                    key={session.session_id}
                    type="button"
                    className="pipeline-step"
                    style={{ width: "100%", textAlign: "left" }}
                    onClick={() => onSelectSession(session.session_id)}
                  >
                    <span className="pipeline-num">
                      <ChatIcon size={12} />
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <strong
                        style={{
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {session.title}
                      </strong>
                      <span>
                        Updated{" "}
                        {new Date(session.updated_at).toLocaleDateString()}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
            <div style={{ marginTop: "14px", display: "flex", gap: "8px" }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={onOpenChat}
              >
                <ChatIcon size={16} />
                <span>Open support chat</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onOpenAgent("policy")}
              >
                <AgentsIcon size={16} />
                <span>Agent workspace</span>
              </button>
            </div>
          </div>
        </div>

        <div className="card">
          <h2 className="card-title">Specialist agents</h2>
          <p className="card-muted">
            Test any specialist directly in the Agent workspace or try a sample
            question in Support chat.
          </p>
          <div className="specialist-grid">
            {SPECIALIST_CARDS.map((item) => (
              <div key={item.id} className="specialist-card">
                <div>
                  <h4>{item.title}</h4>
                  <p>{item.description}</p>
                </div>
                <div className="specialist-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: "6px 10px", fontSize: "0.8rem" }}
                    onClick={() => onOpenAgent(item.id)}
                  >
                    Inspect endpoint
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: "6px 10px", fontSize: "0.8rem" }}
                    onClick={() => onAskInChat(item.sample)}
                  >
                    Try in chat
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
