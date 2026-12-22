import { afterEach, describe, expect, it, vi } from "vitest";
import {
  areDuplicateAdjacentHistoryEntries,
  createRecordId,
  deduplicateAuditEntries,
  deduplicateCertificateRecords,
} from "@/lib/certificate-records";
import { seedCertificates } from "@/mocks/data";

describe("certificate record utilities", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses UUIDs and has a collision-resistant fallback", () => {
    vi.stubGlobal("crypto", { randomUUID: () => "uuid-test" });
    expect(createRecordId()).toBe("uuid-test");

    vi.stubGlobal("crypto", {});
    vi.spyOn(Date, "now").mockReturnValue(1234);
    const first = createRecordId();
    const second = createRecordId();

    expect(first).not.toBe(second);
    expect(first).toMatch(/^1234-\d+-[a-z\d]+$/);
    expect(second).toMatch(/^1234-\d+-[a-z\d]+$/);
  });

  it("keeps the earliest duplicate, preserves demos, and retains distinct signatures", () => {
    const [demo] = seedCertificates();
    if (!demo) throw new Error("Expected seeded demo certificate");
    const earliest = {
      ...demo,
      id: "shared-id",
      source: "devnet" as const,
      createdAt: "2026-01-01T00:00:00.000Z",
      onChain: { ...demo.onChain, txSignature: "same-signature" },
    };
    const duplicateSignature = {
      ...earliest,
      id: "different-id",
      createdAt: "2026-01-02T00:00:00.000Z",
    };
    const duplicateId = {
      ...earliest,
      onChain: { ...earliest.onChain, txSignature: "same-signature" },
      createdAt: "2026-01-03T00:00:00.000Z",
    };
    const distinctSignature = {
      ...earliest,
      onChain: { ...earliest.onChain, txSignature: "other-signature" },
      createdAt: "2026-01-04T00:00:00.000Z",
    };

    const cleaned = deduplicateCertificateRecords([
      duplicateSignature,
      demo,
      distinctSignature,
      earliest,
      duplicateId,
    ]);

    expect(cleaned).toEqual([demo, distinctSignature, earliest]);
  });

  it("keeps the earliest audit entry when ids collide", () => {
    const [demo] = seedCertificates();
    if (!demo) throw new Error("Expected seeded demo certificate");
    const entries = [
      {
        id: "shared-id",
        action: "issue" as const,
        code: demo.code,
        actor: "admin",
        at: "2026-01-02T00:00:00.000Z",
        note: "later",
      },
      {
        id: "shared-id",
        action: "issue" as const,
        code: demo.code,
        actor: "admin",
        at: "2026-01-01T00:00:00.000Z",
        note: "earlier",
      },
    ];

    expect(deduplicateAuditEntries(entries)).toEqual([entries[1]]);
  });

  it("only deduplicates identical adjacent history entries within a minute", () => {
    const [demo] = seedCertificates();
    if (!demo) throw new Error("Expected seeded demo certificate");
    const entry = {
      id: "history-one",
      action: "verify" as const,
      code: demo.code,
      actor: "admin",
      at: "2026-01-01T10:15:05.000Z",
      note: "Diverifikasi",
    };
    const sameMinute = { ...entry, id: "history-two", at: "2026-01-01T10:15:59.000Z" };
    const nextMinute = { ...entry, id: "history-three", at: "2026-01-01T10:16:00.000Z" };

    expect(areDuplicateAdjacentHistoryEntries(entry, sameMinute)).toBe(true);
    expect(areDuplicateAdjacentHistoryEntries(entry, nextMinute)).toBe(false);
  });
});
