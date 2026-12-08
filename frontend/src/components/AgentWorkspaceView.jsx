import React, { useEffect, useState } from "react";
import { runSpecialistAgent } from "../api";
import SourcesList from "./SourcesList";
import { SendIcon } from "./Icons";

const AGENT_META = {
  order: {
    description:
      "Looks up an explicit order number or the signed-in customer's latest order from SQLite.",
    samples: [
      "Where is my latest order?",
      "Check status for order #1",
      "When was my order placed?",
    ],
  },
  product: {
    description:
      "Searches the 1,000-item catalog by name and category and returns up to 5 stock matches.",
    samples: [
      "Show me cotton shirts",
      "Do you have wireless headphones in stock?",
      "Recommend trail running shoes",
    ],
  },
  returns: {
    description:
      "Retrieves return and refund policy passages using the configured semantic, keyword, or hybrid RAG retriever.",
    samples: [
      "How do I return a damaged item?",
      "How long do refunds take?",
      "What is the return window?",
    ],
  },
  loyalty: {
    description:
      "Explains demo loyalty support boundaries without fabricating rewards point balances.",
    samples: [
      "How many rewards points do I have?",
      "Do you offer membership tiers?",
    ],
  },
  policy: {
    description:
      "Retrieves shipping, returns, refunds, payment, and contact policy documents via RAG.",
    samples: [
      "How long does standard shipping take?",
      "What payment methods are accepted?",
      "How do I contact human support?",
    ],
  },
};

export default function AgentWorkspaceView({
  token,
  agents,
  selectedAgentId,
  onSelectAgent,
}) {
  const [question, setQuestion] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [resultsByAgent, setResultsByAgent] = useState({});

  const activeAgent =
    agents.find((item) => item.id === selectedAgentId) || agents[0] || null;
  const activeId = activeAgent?.id || selectedAgentId || "policy";
  const meta = AGENT_META[activeId] || {
    description: "Run this specialist endpoint directly.",
    samples: [],
  };
  const currentResult = resultsByAgent[activeId] || null;

  useEffect(() => {
    if (!question.trim() && meta.samples.length > 0) {
      setQuestion(meta.samples[0]);
    }
  }, [activeId]);

  function handleSelect(agentId) {
    onSelectAgent(agentId);
    setError("");
    const nextSamples = AGENT_META[agentId]?.samples || [];
    setQuestion(nextSamples[0] || "");
  }

  async function handleRun(event) {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || running) return;
    setRunning(true);
    setError("");
    const startedAt = performance.now();
    try {
      const data = await runSpecialistAgent(token, activeId, trimmed);
      const elapsedMs = Math.round(performance.now() - startedAt);
      setResultsByAgent((prev) => ({
        ...prev,
        [activeId]: { ...data, question: trimmed, elapsedMs },
      }));
    } catch (err) {
      setError(err.message || "Specialist request failed.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="page-scroll">
      <div className="page-container">
        <div className="page-header">
          <div>
            <h1 className="page-title">Agent workspace</h1>
            <p className="page-subtitle">
              Invoke each of the five specialists directly via its authenticated
              FastAPI endpoint and inspect retrieved context and RAG sources.
            </p>
          </div>
          {activeAgent ? (
            <span className="badge badge-info badge-mono">
              POST {activeAgent.endpoint}
            </span>
          ) : null}
        </div>

        <div className="workspace-grid">
          <div className="agent-selector-list">
            {agents.map((agent) => (
              <button
                key={agent.id}
                type="button"
                className={`agent-select-card ${
                  agent.id === activeId ? "active" : ""
                }`}
                onClick={() => handleSelect(agent.id)}
              >
                <strong>{agent.name}</strong>
                <code>POST {agent.endpoint}</code>
              </button>
            ))}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div className="card">
              <h2 className="card-title">
                {activeAgent?.name || "Specialist agent"}
              </h2>
              <p className="card-muted">{meta.description}</p>

              {meta.samples.length > 0 ? (
                <div className="sample-prompts">
                  {meta.samples.map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      className="sample-chip"
                      onClick={() => setQuestion(sample)}
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              ) : null}

              {error ? <div className="alert alert-error">{error}</div> : null}

              <form onSubmit={handleRun}>
                <div className="field" style={{ marginBottom: "10px" }}>
                  <label htmlFor="specialist-question">Specialist question</label>
                  <textarea
                    id="specialist-question"
                    className="workspace-input"
                    rows={3}
                    maxLength={2000}
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="Enter a question for this specialist..."
                    disabled={running}
                  />
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                  }}
                >
                  <span style={{ fontSize: "0.78rem", color: "var(--ink-muted)" }}>
                    {question.length} / 2000 characters
                  </span>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={running || !question.trim()}
                  >
                    {running ? (
                      <>
                        <span className="spinner spinner-sm" />
                        <span>Running specialist...</span>
                      </>
                    ) : (
                      <>
                        <SendIcon size={15} />
                        <span>Run {activeId} agent</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>

            {currentResult ? (
              <div className="card">
                <div className="msg-assistant-header">
                  <div className="msg-assistant-badges">
                    <span className="badge badge-accent">
                      {currentResult.agent} specialist
                    </span>
                    <span className="badge badge-info badge-mono">
                      {currentResult.llm_mode}
                    </span>
                  </div>
                  <span className="msg-timestamp">
                    {currentResult.elapsedMs} ms
                  </span>
                </div>

                <div className="section-label">Generated response</div>
                <div className="msg-answer">{currentResult.answer}</div>

                <SourcesList sources={currentResult.sources} />

                <div className="section-label">
                  Retrieved store / RAG context
                </div>
                <div className="context-box">{currentResult.context}</div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
