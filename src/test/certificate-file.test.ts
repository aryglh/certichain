import { webcrypto } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { prepareCertificateFile } from "@/lib/certificate-file";

function makeFile(name: string, type: string, bytes: number[]): File {
  const file = new File([new Uint8Array(bytes)], name, { type }) as File & {
    arrayBuffer: () => Promise<ArrayBuffer>;
  };
  Object.defineProperty(file, "arrayBuffer", {
    value: async () => new Uint8Array(bytes).buffer,
  });
  return file;
}

describe("certificate file validation", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("accepts supported files with matching signatures and returns lowercase SHA-256", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const file = makeFile("sertifikat.png", "image/png", [0x89, 0x50, 0x4e, 0x47, 0x00]);

    await expect(prepareCertificateFile(file)).resolves.toMatchObject({
      name: "sertifikat.png",
      type: "image/png",
      hash: expect.stringMatching(/^[\da-f]{64}$/),
    });
  });

  it("rejects unsupported extensions or MIME types", async () => {
    const file = makeFile("sertifikat.gif", "image/gif", [0x47, 0x49, 0x46, 0x38]);

    await expect(prepareCertificateFile(file)).rejects.toThrow("Jenis file tidak didukung");
  });

  it("rejects empty and oversized files", async () => {
    const emptyFile = makeFile("kosong.pdf", "application/pdf", []);
    const largeFile = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "besar.pdf", {
      type: "application/pdf",
    });

    await expect(prepareCertificateFile(emptyFile)).rejects.toThrow(
      "File sertifikat tidak boleh kosong",
    );
    await expect(prepareCertificateFile(largeFile)).rejects.toThrow("Ukuran file melebihi 5 MB");
  });

  it("rejects a file whose signature does not match its extension and MIME type", async () => {
    const file = makeFile("sertifikat.jpg", "image/jpeg", [0x89, 0x50, 0x4e, 0x47]);

    await expect(prepareCertificateFile(file)).rejects.toThrow("Isi file tidak sesuai jenisnya");
  });
});
