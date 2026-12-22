import type { CertificateInput } from "@/lib/validation";

export interface CertificateDocument extends CertificateInput {
  code: string;
}

export function serializeCertificateDocument(code: string, input: CertificateInput): string {
  const document: CertificateDocument = {
    code,
    nim: input.nim,
    studentName: input.studentName,
    activity: input.activity,
    organizer: input.organizer,
    role: input.role,
    eventDate: input.eventDate,
    description: input.description ?? "",
  };
  return JSON.stringify(document);
}

export function serializeCanonicalCertificateData(
  code: string,
  salt: string,
  input: CertificateInput,
): string {
  return JSON.stringify({
    kode: code,
    salt,
    nim: input.nim,
    nama: input.studentName,
    kegiatan: input.activity,
    penyelenggara: input.organizer,
    tanggal: input.eventDate,
    peran: input.role,
    deskripsi: input.description ?? "",
  });
}

export async function sha256Hex(bytes: BufferSource): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Web Crypto tidak tersedia. Buka aplikasi melalui localhost atau HTTPS.");
  }

  const digest = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function hexToBytes(hash: string): Uint8Array {
  if (!/^[\da-f]{64}$/i.test(hash)) {
    throw new Error("Hash sertifikat harus berisi 64 digit heksadesimal.");
  }

  return Uint8Array.from({ length: 32 }, (_, index) =>
    Number.parseInt(hash.slice(index * 2, index * 2 + 2), 16),
  );
}
