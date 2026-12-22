import { z } from "zod";

const nimError =
  "NIM wajib diisi (3-20 karakter, boleh huruf, angka, titik, strip, dan garis miring).";

// Shared schema: used by forms (client) and by the service layer before persisting
// (acts as the "server" check in this mock; reuse in a real server function later).
export const certificateInputSchema = z.object({
  nim: z
    .string({ required_error: nimError, invalid_type_error: nimError })
    .trim()
    .refine((value) => /^[A-Za-z0-9./ -]{3,20}$/.test(value), nimError),
  studentName: z.string().trim().min(3, "Nama minimal 3 karakter").max(80, "Maksimal 80 karakter"),
  activity: z.string().trim().min(3, "Nama kegiatan minimal 3 karakter").max(120),
  organizer: z.string().trim().min(2, "Penyelenggara wajib diisi").max(80),
  role: z.enum(["Peserta", "Panitia", "Pembicara", "Juara"]),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal wajib diisi"),
  description: z.string().trim().max(300, "Maksimal 300 karakter").optional().default(""),
});

export type CertificateInput = z.infer<typeof certificateInputSchema>;

export const MAX_CERTIFICATE_FILE_SIZE = 5 * 1024 * 1024;

const certificateMimeTypes: Record<string, string> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
};

export const certificateFileMetadataSchema = z
  .object({
    name: z.string(),
    type: z.string(),
    size: z.number().nonnegative(),
  })
  .superRefine(({ name, type, size }, context) => {
    if (size === 0) {
      context.addIssue({
        code: "custom",
        message: "File sertifikat tidak boleh kosong",
        path: ["size"],
      });
    } else if (size > MAX_CERTIFICATE_FILE_SIZE) {
      context.addIssue({
        code: "custom",
        message: "Ukuran file melebihi 5 MB",
        path: ["size"],
      });
    }

    const extension = name.slice(name.lastIndexOf(".")).toLowerCase();
    if (!certificateMimeTypes[extension] || certificateMimeTypes[extension] !== type) {
      context.addIssue({
        code: "custom",
        message: "Jenis file tidak didukung",
        path: ["type"],
      });
    }
  });

export const verifyQuerySchema = z
  .string()
  .trim()
  .min(4, "Masukkan kode atau hash")
  .max(80)
  .regex(/^[A-Za-z0-9-]+$/, "Hanya huruf, angka, dan tanda hubung");
