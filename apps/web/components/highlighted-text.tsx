import { memo } from "react";
import { buildSegments } from "@/lib/highlight";
import { labelStyle } from "@/lib/labels";
import type { Entity } from "@/lib/types";

export const HighlightedText = memo(function HighlightedText({
  text,
  entities,
  enabled,
  activeId,
}: {
  text: string;
  entities: Entity[];
  enabled: Set<string>;
  activeId?: number | null;
}) {
  const segments = buildSegments(text, entities, enabled);
  return (
    <div className="whitespace-pre-wrap break-words font-mono text-[13px] leading-6 text-stone-800" data-testid="document-text">
      {segments.map((s, i) =>
        s.entity ? (
          <mark
            key={i}
            id={`ent-${s.entity.id}`}
            data-label={s.entity.label}
            title={`${labelStyle(s.entity.label).name} · ${s.entity.source === "rule" ? "rule" : "model"}`}
            className={`rounded px-0.5 ring-1 ring-inset ${labelStyle(s.entity.label).mark} ${
              activeId === s.entity.id ? "outline-2 outline-offset-1 outline-indigo-500" : ""
            }`}
          >
            {s.text}
          </mark>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </div>
  );
});
