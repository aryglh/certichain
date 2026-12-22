import { webcrypto } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  hexToBytes,
  serializeCanonicalCertificateData,
  serializeCertificateDocument,
  sha256Hex,
} from "@/lib/certificate-hash";
import type { CertificateInput } from "@/lib/validation";

const certificate: CertificateInput = {
  nim: "DUMMY-2101",
  studentName: "Andi Pratama",
  activity: "Workshop",
  organizer: "Kampus",
  role: "Peserta",
  eventDate: "2026-01-02",
  description: "",
};

describe("certificate document hashing", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("hashes the canonical UTF-8 JSON bytes as lowercase SHA-256 hex", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const document = serializeCertificateDocument("CC-TEST-1", certificate);
    const hash = await sha256Hex(new TextEncoder().encode(document));

    expect(document).toBe(
      '{"code":"CC-TEST-1","nim":"DUMMY-2101","studentName":"Andi Pratama","activity":"Workshop","organizer":"Kampus","role":"Peserta","eventDate":"2026-01-02","description":""}',
    );
    expect(hash).toBe("002642c11182ad0ca6eaee4070a4165b73403ccf06a9b8f857f846311d7a2b74");
    expect(hexToBytes(hash)).toHaveLength(32);
  });

  it("produces a different digest when the document bytes change", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const original = serializeCertificateDocument("CC-TEST-1", certificate);
    const modified = original.replace('"Workshop"', '"Modified Workshop"');

    expect(await sha256Hex(new TextEncoder().encode(modified))).not.toBe(
      await sha256Hex(new TextEncoder().encode(original)),
    );
  });

  it("serializes the memo certificate hash payload in its fixed field order", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const canonical = serializeCanonicalCertificateData("CC-TEST-1", "ab12", certificate);

    expect(canonical).toBe(
      '{"kode":"CC-TEST-1","salt":"ab12","nim":"DUMMY-2101","nama":"Andi Pratama","kegiatan":"Workshop","penyelenggara":"Kampus","tanggal":"2026-01-02","peran":"Peserta","deskripsi":""}',
    );
    expect(await sha256Hex(new TextEncoder().encode(canonical))).toMatch(/^[\da-f]{64}$/);
  });
});
