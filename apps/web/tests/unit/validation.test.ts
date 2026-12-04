import { describe, expect, it } from "vitest";
import {
  filtersToSearchParams,
  isPdfSignature,
  parseListFilters,
  sanitizeFilename,
  uploadRequestSchema,
} from "@/lib/validation";

describe("parseListFilters", () => {
  it("parses valid params", () => {
    expect(parseListFilters({ type: "invoice", status: "processed", q: " acme ", page: "2" })).toEqual({
      type: "invoice", status: "processed", q: "acme", page: 2, pageSize: 20,
    });
  });

  it("falls back to defaults for invalid values", () => {
    expect(parseListFilters(new URLSearchParams("type=banana&page=-3&pageSize=9999&q="))).toEqual({
      type: undefined, status: undefined, q: undefined, page: 1, pageSize: 20,
    });
  });

  it("round-trips through search params", () => {
    const f = parseListFilters({ type: "cv", q: "python", page: "3" });
    expect(parseListFilters(filtersToSearchParams(f))).toEqual(f);
  });
});

describe("uploadRequestSchema", () => {
  it("accepts PDFs", () => {
    expect(uploadRequestSchema.safeParse({ filename: "a.PDF", size: 10, contentType: "application/pdf" }).success).toBe(true);
  });
  it.each([
    { filename: "a.exe", size: 10, contentType: "application/pdf" },
    { filename: "a.pdf", size: 0, contentType: "application/pdf" },
    { filename: "a.pdf", size: 10, contentType: "text/html" },
  ])("rejects %o", (body) => {
    expect(uploadRequestSchema.safeParse(body).success).toBe(false);
  });
});

describe("sanitizeFilename", () => {
  it("strips paths and unsafe characters", () => {
    expect(sanitizeFilename("../../etc/Invoice March (1).pdf")).toBe("Invoice_March_1_.pdf");
    expect(sanitizeFilename("report")).toBe("report.pdf");
  });
});

describe("isPdfSignature", () => {
  const enc = (s: string) => new TextEncoder().encode(s);
  it("detects %PDF- even after leading bytes", () => {
    expect(isPdfSignature(enc("%PDF-1.7\n..."))).toBe(true);
    expect(isPdfSignature(enc("\n\n%PDF-1.4"))).toBe(true);
    expect(isPdfSignature(enc("<html>"))).toBe(false);
  });
});
