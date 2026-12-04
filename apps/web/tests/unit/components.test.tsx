import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatusBadge, TypeBadge } from "@/components/badges";
import { HighlightedText } from "@/components/highlighted-text";
import { Snippet } from "@/components/snippet";

describe("HighlightedText", () => {
  it("wraps entities in labelled marks", () => {
    render(
      <HighlightedText
        text="Pay Acme Corp $500"
        entities={[
          { id: 1, label: "ORG", start_char: 4, end_char: 13, text: "Acme Corp", source: "model" },
          { id: 2, label: "MONEY", start_char: 14, end_char: 18, text: "$500", source: "model" },
        ]}
        enabled={new Set(["ORG", "MONEY"])}
      />,
    );
    const marks = document.querySelectorAll("mark");
    expect([...marks].map((m) => [m.textContent, m.dataset.label])).toEqual([["Acme Corp", "ORG"], ["$500", "MONEY"]]);
    expect(screen.getByTestId("document-text")).toHaveTextContent("Pay Acme Corp $500");
  });
});

describe("badges", () => {
  it("shows type with confidence", () => {
    render(<TypeBadge type="invoice" confidence={0.934} />);
    expect(screen.getByText("Invoice")).toBeInTheDocument();
    expect(screen.getByText("93%")).toBeInTheDocument();
  });
  it("shows status", () => {
    render(<StatusBadge status="failed" />);
    expect(screen.getByText("Failed")).toBeInTheDocument();
  });
});

describe("Snippet", () => {
  it("highlights search matches", () => {
    render(<Snippet value={"the \u0001governing\u0002 law"} />);
    expect(screen.getByText("governing").tagName).toBe("MARK");
  });
});
