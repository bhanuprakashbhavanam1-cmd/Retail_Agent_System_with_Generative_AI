import React from "react";
import { SourceIcon } from "./Icons";

export default function SourcesList({ sources }) {
  if (!Array.isArray(sources) || sources.length === 0) {
    return null;
  }

  return (
    <div className="sources-block">
      <div className="sources-heading">
        <SourceIcon size={13} />
        <span>Retrieved sources ({sources.length})</span>
      </div>
      <div className="sources-list">
        {sources.map((source, index) => {
          const title = source.title || `${source.type || "source"} #${source.id || index + 1}`;
          const hasScore = typeof source.score === "number" && source.score > 0;
          return (
            <div key={`${source.type}-${source.id}-${index}`} className="source-chip">
              <span>{source.type || "record"}</span>
              <strong>{title}</strong>
              {source.id ? <span className="badge-mono">#{source.id}</span> : null}
              {hasScore ? (
                <span className="source-score" title="Relevance score">
                  {source.score.toFixed(3)}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
