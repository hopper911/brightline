import { describe, expect, it } from "vitest";
import {
  canonicalizeJournalMediaRef,
  preferJournalImportFullKey,
  preferJournalImportThumbKey,
  resolveJournalArticleMediaUrl,
  resolveJournalCardMediaUrl,
} from "@/lib/journal-media";

describe("journal import media helpers", () => {
  it("swaps full ↔ thumb object keys", () => {
    expect(preferJournalImportThumbKey("journal/import/erny/01.webp")).toBe(
      "journal/import/erny/01-thumb.webp"
    );
    expect(preferJournalImportFullKey("journal/import/erny/01-thumb.webp")).toBe(
      "journal/import/erny/01.webp"
    );
  });

  it("resolves article and card URLs through the public media route", () => {
    expect(resolveJournalArticleMediaUrl("journal/import/erny/01.webp")).toBe(
      "/api/media/public?key=journal%2Fimport%2Ferny%2F01.webp"
    );
    expect(resolveJournalCardMediaUrl("journal/import/erny/01.webp")).toBe(
      "/api/media/public?key=journal%2Fimport%2Ferny%2F01-thumb.webp"
    );
  });

  it("canonicalizes r2.dev URLs and strips Adobe hosts", () => {
    expect(
      canonicalizeJournalMediaRef(
        "https://pub-e4f27d327e8c4c10ba1bf416083a4e72.r2.dev/journal/import/erny/01.webp"
      )
    ).toBe("/api/media/public?key=journal%2Fimport%2Ferny%2F01.webp");
    expect(
      canonicalizeJournalMediaRef("https://cdn.myportfolio.com/foo/bar_rw_1920.jpg?h=abc")
    ).toBe("");
  });
});
