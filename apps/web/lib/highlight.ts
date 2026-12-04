import type { Entity } from "./types";

export type Segment = { text: string; entity?: Entity };

/**
 * Split text into plain and entity segments. Entities are sorted by offset; overlapping
 * or out-of-range entities are skipped so the text is always reproduced exactly.
 */
export function buildSegments(text: string, entities: Entity[], enabled?: Set<string>): Segment[] {
  const sorted = entities
    .filter((e) => (!enabled || enabled.has(e.label)) && e.start_char >= 0 && e.end_char <= text.length && e.end_char > e.start_char)
    .sort((a, b) => a.start_char - b.start_char || b.end_char - a.end_char);

  const out: Segment[] = [];
  let pos = 0;
  for (const e of sorted) {
    if (e.start_char < pos) continue; // overlaps the previous entity
    if (e.start_char > pos) out.push({ text: text.slice(pos, e.start_char) });
    out.push({ text: text.slice(e.start_char, e.end_char), entity: e });
    pos = e.end_char;
  }
  if (pos < text.length) out.push({ text: text.slice(pos) });
  return out;
}

/** Group entities by label, then by distinct text, with occurrence counts and the first entity id. */
export function groupEntities(entities: Entity[]) {
  const groups = new Map<string, Map<string, { count: number; firstId: number }>>();
  for (const e of entities) {
    const byText = groups.get(e.label) ?? new Map();
    const key = e.text.replace(/\s+/g, " ");
    const cur = byText.get(key);
    byText.set(key, cur ? { ...cur, count: cur.count + 1 } : { count: 1, firstId: e.id });
    groups.set(e.label, byText);
  }
  return groups;
}

/** Split a ts_headline snippet into plain/match parts using the control-character markers. */
export function splitSnippet(snippet: string, start = "\u0001", stop = "\u0002") {
  const parts: { text: string; match: boolean }[] = [];
  for (const chunk of snippet.split(start)) {
    const [match, rest] = chunk.includes(stop) ? chunk.split(stop, 2) : [null, chunk];
    if (match !== null) parts.push({ text: match, match: true });
    if (rest) parts.push({ text: rest, match: false });
  }
  return parts;
}
