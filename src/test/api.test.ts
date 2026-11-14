import { describe, expect, it } from "vitest";
import {
  deriveTags,
  documentTitleSchema,
  normalizeQuery,
  pdfFileSchema,
  questionSchema,
  searchQuerySchema,
  shouldRestoreDocument,
} from "@/lib/api";

describe("normalizeQuery", () => {
  it("lowercases, trims and collapses whitespace", () => {
    expect(normalizeQuery("  Quantum   Computing \n Trends ")).toBe("quantum computing trends");
  });

  it("treats casing/spacing variants as the same run key", () => {
    expect(normalizeQuery("AI Agents")).toBe(normalizeQuery("ai   agents"));
  });
});

describe("deriveTags", () => {
  it("returns up to four capitalised keywords, skipping stopwords", () => {
    const tags = deriveTags(
      "Blockchain enables blockchain ledgers with the identity identity layer and smart smart contracts contracts",
    );
    expect(tags.length).toBeLessThanOrEqual(4);
    expect(tags).toContain("Blockchain");
    expect(tags).not.toContain("With");
  });

  it("returns an empty list for text without qualifying words", () => {
    expect(deriveTags("a b c 12 !!")).toEqual([]);
  });
});

describe("validation schemas", () => {
  it("rejects an empty query and accepts a trimmed one", () => {
    expect(searchQuerySchema.safeParse("   ").success).toBe(false);
    expect(searchQuerySchema.parse("  hello  ")).toBe("hello");
  });

  it("caps query and question length", () => {
    expect(searchQuerySchema.safeParse("x".repeat(501)).success).toBe(false);
    expect(questionSchema.safeParse("x".repeat(2001)).success).toBe(false);
    expect(questionSchema.safeParse("What is this about?").success).toBe(true);
  });

  it("validates document titles", () => {
    expect(documentTitleSchema.safeParse("").success).toBe(false);
    expect(documentTitleSchema.safeParse("y".repeat(121)).success).toBe(false);
    expect(documentTitleSchema.parse(" Report ")).toBe("Report");
  });

  it("accepts only non-empty PDFs under the size limit", () => {
    const pdf = new File(["%PDF-1.4"], "paper.pdf", { type: "application/pdf" });
    const empty = new File([], "paper.pdf", { type: "application/pdf" });
    const txt = new File(["hello"], "notes.txt", { type: "text/plain" });
    expect(pdfFileSchema.safeParse(pdf).success).toBe(true);
    expect(pdfFileSchema.safeParse(empty).success).toBe(false);
    expect(pdfFileSchema.safeParse(txt).success).toBe(false);
  });
});

describe("document recovery", () => {
  it("restores a missing backend document when a saved copy exists", () => {
    expect(shouldRestoreDocument(404, "Not found", true, false)).toBe(true);
    expect(shouldRestoreDocument(200, "", true, false)).toBe(false);
  });

  it("does not repeat recovery or try it without a saved source", () => {
    expect(shouldRestoreDocument(404, "Not found", true, true)).toBe(false);
    expect(shouldRestoreDocument(404, "Not found", false, false)).toBe(false);
  });
});
