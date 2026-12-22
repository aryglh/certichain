import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { FileText, Image as ImageIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  isImageCertificateFile,
  prepareCertificateFile,
  type PreparedCertificateFile,
} from "@/lib/certificate-file";
import { certificateInputSchema, type CertificateInput } from "@/lib/validation";
import { STUDENTS, ACTIVITIES } from "@/mocks/data";

const ROLES = ["Peserta", "Panitia", "Pembicara", "Juara"] as const;
const FILE_ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

interface CertificateFormProps {
  initial?: Partial<CertificateInput>;
  submitLabel: string;
  submitDisabled?: boolean;
  submitStatus?: string;
  requireFile?: boolean;
  existingFileHashes?: { hash: string; code: string }[];
  onSubmit: (data: CertificateInput, file?: File) => Promise<void> | void;
}

function formatFileSize(size: number): string {
  return `${(size / 1024 / 1024).toFixed(2)} MB`;
}

export function CertificateForm({
  initial,
  submitLabel,
  submitDisabled = false,
  submitStatus,
  requireFile = false,
  existingFileHashes = [],
  onSubmit,
}: CertificateFormProps) {
  const [values, setValues] = useState({
    nim: initial?.nim ?? "",
    studentName: initial?.studentName ?? "",
    activity: initial?.activity ?? "",
    organizer: initial?.organizer ?? "BEM Universitas Contoh",
    role: initial?.role ?? "Peserta",
    eventDate: initial?.eventDate ?? "",
    description: initial?.description ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [fileError, setFileError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<PreparedCertificateFile | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileSelectionRef = useRef(0);
  const submitInFlightRef = useRef(false);

  const set = (key: keyof typeof values, value: string) =>
    setValues((current) => ({ ...current, [key]: value }));

  const duplicate = selectedFile
    ? existingFileHashes.find((record) => record.hash === selectedFile.hash)
    : undefined;
  const inputIsValid = certificateInputSchema.safeParse(values).success;
  const fileIsReady = !requireFile || (!!selectedFile && !fileError && !duplicate);

  useEffect(() => {
    if (!selectedFile || !isImageCertificateFile(selectedFile.type)) {
      setPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(selectedFile.file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const selectFile = async (file: File | undefined) => {
    const selection = ++fileSelectionRef.current;
    setSelectedFile(null);
    setFileError(null);
    if (!file) return;

    try {
      const prepared = await prepareCertificateFile(file);
      if (selection === fileSelectionRef.current) {
        setSelectedFile(prepared);
      }
    } catch (error) {
      if (selection === fileSelectionRef.current) {
        setFileError(error instanceof Error ? error.message : "Gagal memeriksa file sertifikat");
      }
    }
  };

  const removeFile = () => {
    fileSelectionRef.current += 1;
    setSelectedFile(null);
    setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitInFlightRef.current) return;
    const parsed = certificateInputSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      parsed.error.issues.forEach((issue) => {
        nextErrors[String(issue.path[0])] ??= issue.message;
      });
      setErrors(nextErrors);
      return;
    }
    if (requireFile && !selectedFile) {
      setFileError(fileError ?? "File sertifikat wajib diisi");
      return;
    }
    if (duplicate) return;

    setErrors({});
    submitInFlightRef.current = true;
    setBusy(true);
    try {
      await onSubmit(parsed.data, selectedFile?.file);
    } finally {
      submitInFlightRef.current = false;
      setBusy(false);
    }
  };

  const field = (key: string, label: string, element: ReactNode) => (
    <div className="space-y-1.5">
      <Label htmlFor={key}>{label}</Label>
      {element}
      {errors[key] && <p className="text-xs font-medium text-destructive">{errors[key]}</p>}
    </div>
  );

  return (
    <form
      onSubmit={submit}
      noValidate
      className="card-surface grid gap-5 p-5 sm:grid-cols-2 sm:p-7"
    >
      <div className="space-y-1.5 sm:col-span-2">
        <Label>Isi cepat</Label>
        <div className="flex flex-wrap gap-2">
          {STUDENTS.map((student) => (
            <Button
              key={student.nim}
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                set("nim", student.nim);
                set("studentName", student.name.replace(/\s+\(dummy\)$/i, ""));
              }}
            >
              {student.nim} (dummy)
            </Button>
          ))}
        </div>
      </div>

      {field(
        "nim",
        "NIM",
        <Input
          id="nim"
          placeholder="Contoh: G.211.24.0024"
          value={values.nim}
          onChange={(event) => set("nim", event.target.value)}
          className="font-mono"
        />,
      )}
      {field(
        "studentName",
        "Nama mahasiswa",
        <Input
          id="studentName"
          value={values.studentName}
          onChange={(event) => set("studentName", event.target.value)}
        />,
      )}
      <div className="sm:col-span-2">
        {field(
          "activity",
          "Nama kegiatan",
          <>
            <Input
              id="activity"
              list="acts"
              value={values.activity}
              onChange={(event) => set("activity", event.target.value)}
            />
            <datalist id="acts">
              {ACTIVITIES.map((activity) => (
                <option key={activity} value={activity} />
              ))}
            </datalist>
          </>,
        )}
      </div>
      {field(
        "organizer",
        "Penyelenggara",
        <Input
          id="organizer"
          value={values.organizer}
          onChange={(event) => set("organizer", event.target.value)}
        />,
      )}
      {field(
        "eventDate",
        "Tanggal kegiatan",
        <Input
          id="eventDate"
          type="date"
          value={values.eventDate}
          onChange={(event) => set("eventDate", event.target.value)}
        />,
      )}
      {field(
        "role",
        "Peran",
        <select
          id="role"
          value={values.role}
          onChange={(event) => set("role", event.target.value)}
          className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm"
        >
          {ROLES.map((role) => (
            <option key={role}>{role}</option>
          ))}
        </select>,
      )}
      <div className="sm:col-span-2">
        {field(
          "description",
          "Deskripsi (opsional)",
          <Textarea
            id="description"
            rows={3}
            value={values.description}
            onChange={(event) => set("description", event.target.value)}
          />,
        )}
      </div>

      {requireFile && (
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="certificate-file">File sertifikat</Label>
          <input
            ref={fileInputRef}
            id="certificate-file"
            type="file"
            accept={FILE_ACCEPT}
            className="sr-only"
            aria-label="File sertifikat"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              void selectFile(file);
              event.currentTarget.value = "";
            }}
          />
          <label
            htmlFor="certificate-file"
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              void selectFile(event.dataTransfer.files[0]);
            }}
            className={`flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed p-5 text-center transition-colors ${
              dragging ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"
            }`}
          >
            <span className="font-medium">
              {dragging ? "Lepaskan file di sini" : "Pilih atau seret file sertifikat ke sini"}
            </span>
            <span className="mt-1 text-xs text-muted-foreground">
              PDF, JPG, atau PNG, maksimal 5 MB. File disimpan di browser ini dan tidak dikirim ke
              server mana pun. Yang dicatat ke blockchain hanya kode dan hash.
            </span>
          </label>

          {fileError && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {fileError}
            </p>
          )}
          {selectedFile && (
            <div className="rounded-lg border border-border p-3">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={`Pratinjau ${selectedFile.name}`}
                  className="mb-3 max-h-56 max-w-full rounded object-contain"
                />
              ) : (
                <div className="mb-3 flex items-center gap-3">
                  <FileText className="h-8 w-8 shrink-0 text-primary" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="break-all font-medium">{selectedFile.name}</p>
                    <p className="text-xs text-muted-foreground">
                      PDF · {selectedFile.type} · {formatFileSize(selectedFile.size)}
                    </p>
                  </div>
                </div>
              )}
              {previewUrl && (
                <div className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
                  <ImageIcon className="h-4 w-4" aria-hidden="true" />
                  <span className="break-all">{selectedFile.name}</span>
                  <span className="shrink-0">
                    {selectedFile.type} · {formatFileSize(selectedFile.size)}
                  </span>
                </div>
              )}
              <p className="text-xs font-medium">Hash file (SHA-256)</p>
              <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
                {selectedFile.hash}
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mt-3"
                onClick={removeFile}
              >
                Hapus file
              </Button>
            </div>
          )}
          {duplicate && (
            <p role="alert" className="text-sm font-medium text-destructive">
              File ini sudah pernah diterbitkan dengan kode {duplicate.code}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            File sertifikat dapat memuat data pribadi. Jangan unggah dokumen asli tanpa persetujuan
            pemiliknya.
          </p>
        </div>
      )}

      <div className="flex justify-end sm:col-span-2">
        <Button
          type="submit"
          disabled={busy || submitDisabled || !inputIsValid || !fileIsReady || !!duplicate}
          size="lg"
        >
          {busy ? (submitStatus ?? "Mencatat ke devnet…") : submitLabel}
        </Button>
      </div>
    </form>
  );
}
