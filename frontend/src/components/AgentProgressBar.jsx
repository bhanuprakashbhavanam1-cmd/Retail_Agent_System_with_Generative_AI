import React from "react";
import { CheckIcon } from "./Icons";

const SPECIALIST_BY_INTENT = {
  order: "Order specialist",
  product: "Product specialist",
  returns: "Returns specialist",
  loyalty: "Loyalty specialist",
  policy: "Store policy specialist",
};

export function AgentProgressBar({ progress }) {
  const completedAgents = new Set(progress.completedAgents || []);
  const intent = progress.intent || "";
  const specialistLabel =
    progress.specialistLabel ||
    SPECIALIST_BY_INTENT[intent] ||
    "Specialist";

  const steps = [
    {
      key: "intent_agent",
      label: "Intent router",
      done: completedAgents.has("intent_agent"),
      active: !completedAgents.has("intent_agent"),
      meta: intent ? intent : null,
    },
    {
      key: "specialist",
      label: specialistLabel,
      done: Boolean(progress.specialistDone),
      active: completedAgents.has("intent_agent") && !progress.specialistDone,
      meta: null,
    },
    {
      key: "response_agent",
      label: "Response writer",
      done: completedAgents.has("response_agent"),
      active: Boolean(progress.specialistDone) && !completedAgents.has("response_agent"),
      meta: null,
    },
  ];

  const completedCount = steps.filter((step) => step.done).length;
  const percent = Math.round((completedCount / steps.length) * 100);

  return (
    <div className="progress-card glass-panel" role="status" aria-live="polite">
      <div className="progress-header">
        <div className="progress-title-row">
          <span className="pulse-dot" aria-hidden="true" />
          <span className="progress-title">
            {completedCount === 0 && "Routing request…"}
            {completedCount === 1 && `Consulting ${specialistLabel.toLowerCase()}…`}
            {completedCount === 2 && "Composing answer…"}
            {completedCount === 3 && "Finalizing response…"}
          </span>
        </div>
        <span className="progress-percent">{percent}%</span>
      </div>

      <div className="progress-track" aria-hidden="true">
        <div
          className="progress-fill"
          style={{ width: `${Math.max(percent, 10)}%` }}
        />
      </div>

      <div className="progress-steps">
        {steps.map((step, index) => (
          <div
            key={step.key}
            className={`progress-step ${step.done ? "is-done" : ""} ${
              step.active ? "is-active" : ""
            }`}
          >
            <span className="progress-step-badge">
              {step.done ? <CheckIcon size={11} /> : index + 1}
            </span>
            <span className="progress-step-label">{step.label}</span>
            {step.meta && <span className="progress-intent-tag">{step.meta}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
