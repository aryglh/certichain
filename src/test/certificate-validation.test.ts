import { describe, expect, it } from "vitest";
import { certificateInputSchema } from "@/lib/validation";

const validCertificate = {
  nim: "G.211.24.0024",
  studentName: "Nama Mahasiswa",
  activity: "Workshop",
  organizer: "Kampus",
  role: "Peserta",
  eventDate: "2026-01-02",
  description: "",
};

const nimError =
  "NIM wajib diisi (3-20 karakter, boleh huruf, angka, titik, strip, dan garis miring).";

describe("certificate NIM validation", () => {
  it.each([
    "A12",
    "A".repeat(20),
    "G.211.24.0024",
    "A11.2024.15001",
    "2024-001",
    "ABC/ 123",
  ])(
    "accepts NIM %s",
    (nim) => {
      expect(
        certificateInputSchema.safeParse({ ...validCertificate, nim }).success,
      ).toBe(true);
    },
  );

  it("trims surrounding whitespace before validating and returning the NIM", () => {
    const result = certificateInputSchema.safeParse({
      ...validCertificate,
      nim: "  G.211.24.0024  ",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.nim).toBe("G.211.24.0024");
    }
  });

  it.each(["", "ab", "A".repeat(21), "ABC_123"])(
    "rejects invalid NIM %j with the specified message",
    (nim) => {
      const result = certificateInputSchema.safeParse({ ...validCertificate, nim });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(nimError);
      }
    },
  );

  it("uses the same validation message when NIM is missing", () => {
    const certificateWithoutNim: Record<string, unknown> = { ...validCertificate };
    delete certificateWithoutNim["nim"];
    const result = certificateInputSchema.safeParse(certificateWithoutNim);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(nimError);
    }
  });
});
