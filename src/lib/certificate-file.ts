import { sha256Hex } from "@/lib/certificate-hash";
import { certificateFileMetadataSchema } from "@/lib/validation";

export interface PreparedCertificateFile {
  file: File;
  hash: string;
  name: string;
  type: string;
  size: number;
}

const fileTypes = {
  ".pdf": [0x25, 0x50, 0x44, 0x46],
  ".jpg": [0xff, 0xd8, 0xff],
  ".jpeg": [0xff, 0xd8, 0xff],
  ".png": [0x89, 0x50, 0x4e, 0x47],
} as const;

export async function prepareCertificateFile(file: File): Promise<PreparedCertificateFile> {
  const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
  const expectedSignature = fileTypes[extension as keyof typeof fileTypes];
  const metadata = certificateFileMetadataSchema.safeParse({
    name: file.name,
    type: file.type,
    size: file.size,
  });
  if (!metadata.success) {
    throw new Error(metadata.error.issues[0]?.message ?? "Jenis file tidak didukung");
  }
  if (!expectedSignature) throw new Error("Jenis file tidak didukung");

  let bytes: ArrayBuffer;
  try {
    bytes = await file.arrayBuffer();
  } catch {
    throw new Error("Gagal membaca file sertifikat");
  }

  const fileBytes = new Uint8Array(bytes);
  const signatureMatches = expectedSignature.every((byte, index) => fileBytes[index] === byte);
  if (!signatureMatches) {
    throw new Error("Isi file tidak sesuai jenisnya");
  }

  return {
    file,
    hash: await sha256Hex(bytes),
    name: file.name,
    type: file.type,
    size: file.size,
  };
}

export function isImageCertificateFile(type: string): boolean {
  return type === "image/jpeg" || type === "image/png";
}
