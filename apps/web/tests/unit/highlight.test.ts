import { describe, expect, it } from "vitest";
import { buildSegments, groupEntities, splitSnippet } from "@/lib/highlight";
import type { Entity } from "@/lib/types";

const ent = (id: number, label: string, start: number, end: number, text = ""): Entity => ({
  id, label, start_char: start, end_char: end, text, source: "model",
});

describe("buildSegments", () => {
  const text = "John Smith works at Acme Corp.";

  it("reproduces the text exactly and marks entities", () => {
    const segs = buildSegments(text, [ent(2, "ORG", 20, 29), ent(1, "PERSON", 0, 10)]);
    expect(segs.map((s) => s.text).join("")).toBe(text);
    expect(segs.filter((s) => s.entity).map((s) => [s.text, s.entity!.label])).toEqual([
      ["John Smith", "PERSON"],
      ["Acme Corp", "ORG"],
    ]);
  });

  it("skips overlapping and out-of-range entities", () => {
    const segs = buildSegments(text, [ent(1, "PERSON", 0, 10), ent(2, "PERSON", 5, 10), ent(3, "ORG", 25, 999)]);
    expect(segs.filter((s) => s.entity)).toHaveLength(1);
    expect(segs.map((s) => s.text).join("")).toBe(text);
  });

  it("only highlights enabled labels", () => {
    const segs = buildSegments(text, [ent(1, "PERSON", 0, 10), ent(2, "ORG", 20, 29)], new Set(["ORG"]));
    expect(segs.filter((s) => s.entity).map((s) => s.entity!.label)).toEqual(["ORG"]);
  });
});

describe("groupEntities", () => {
  it("counts distinct texts per label and keeps the first id", () => {
    const g = groupEntities([ent(1, "ORG", 0, 1, "Acme"), ent(2, "ORG", 5, 6, "Acme"), ent(3, "ORG", 9, 10, "Globex")]);
    expect(g.get("ORG")!.get("Acme")).toEqual({ count: 2, firstId: 1 });
    expect(g.get("ORG")!.size).toBe(2);
  });
});

describe("splitSnippet", () => {
  it("splits ts_headline markers into match parts", () => {
    expect(splitSnippet("a \u0001law\u0002 b \u0001x\u0002")).toEqual([
      { text: "a ", match: false },
      { text: "law", match: true },
      { text: " b ", match: false },
      { text: "x", match: true },
    ]);
  });
});
