import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { ExternalLink, FileUp, Search, ShieldCheck } from "lucide-react";
import { PublicHeader } from "@/components/certichain/PublicHeader";
import { DataLayerBadge, DemoBadge } from "@/components/certichain/StatusBadge";
import { Spinner } from "@/components/certichain/States";
import { JelaskanHasil } from "@/components/JelaskanHasil";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStore, fmtDateTime } from "@/lib/store";
import { prepareCertificateFile } from "@/lib/certificate-file";
import { verifyQuerySchema } from "@/lib/validation";

export const Route = createFileRoute("/verify")({
  validateSearch: z.object({ code: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Verifikasi Sertifikat — CertiChain" },
      {
        name: "description",
        content: "Cek kode atau hash sertifikat di Solana devnet. Tanpa login.",
      },
      { property: "og:title", content: "Verifikasi Sertifikat — CertiChain" },
      {
        property: "og:description",
        content: "Masukkan kode atau hash untuk mengecek bukti sertifikat di devnet.",
      },
    ],
  }),
  component: VerifyPage,
});

function VerifyPage() {
  const { code } = Route.useSearch();
  const navigate = useNavigate();
  const { verify, ready, certificates } = useStore();
  const [query, setQuery] = useState(code ?? "");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof verify>> | null>(null);
  const [isFileCheck, setIsFileCheck] = useState(false);

  const run = async (value: string) => {
    setIsFileCheck(false);
    const parsed = verifyQuerySchema.safeParse(value);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Input tidak valid");
      setResult(null);
      return;
    }

    setError(null);
    setLoading(true);
    try {
      setResult(await verify(parsed.data));
    } catch (verificationError) {
      setResult(null);
      setError(
        verificationError instanceof Error
          ? verificationError.message
          : "Gagal membaca akun sertifikat dari devnet.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (ready && code) {
      setQuery(code);
      void run(code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, code]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = query.trim();
    navigate({ to: "/verify", search: { code: value } });
    if (value === code) void run(value);
  };

  const checkFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setIsFileCheck(true);
    setLoading(true);
    try {
      const preparedFile = await prepareCertificateFile(file);
      setQuery(preparedFile.hash);
      setResult(await verify(preparedFile.hash));
    } catch (verificationError) {
      setResult(null);
      setError(
        verificationError instanceof Error
          ? verificationError.message
          : "Gagal memeriksa file sertifikat.",
      );
    } finally {
      setLoading(false);
    }
  };

  const suggestedCertificates = certificates
    .filter((certificate) => certificate.source === "demo")
    .slice(0, 2);

  return (
    <div className="min-h-screen">
      <PublicHeader />
      <main className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
        <ShieldCheck className="h-8 w-8 text-primary" />
        <h1 className="mt-4 text-3xl font-bold sm:text-4xl">Verifikasi sertifikat</h1>
        <p className="mt-2 text-muted-foreground">
          Masukkan kode atau hash dokumen, atau pilih file sertifikat untuk dicocokkan dengan
          catatan lokal dan Solana devnet.
        </p>

        <form onSubmit={submit} noValidate className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="CC-2026-… atau hash SHA-256"
            className="h-11 font-mono"
            aria-label="Kode atau hash"
            aria-invalid={!!error}
          />
          <Button type="submit" size="lg" className="h-11" disabled={loading}>
            <Search className="h-4 w-4" /> Cek
          </Button>
        </form>

        <section className="mt-6 rounded-lg border p-4">
          <h2 className="font-semibold">Cek dengan file</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Pilih file PDF, JPG, atau PNG untuk menghitung hash SHA-256 di browser ini.
          </p>
          <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm text-primary underline">
            <FileUp className="h-4 w-4" /> Pilih file sertifikat
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              className="sr-only"
              aria-label="Pilih file sertifikat PDF, JPG, atau PNG"
              disabled={loading || !ready}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                void checkFile(file);
                event.currentTarget.value = "";
              }}
            />
          </label>
        </section>

        {error && (
          <p role="alert" className="mt-3 text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          Contoh kode DEMO:{" "}
          {suggestedCertificates.map((certificate) => (
            <button
              key={certificate.id}
              type="button"
              onClick={() => {
                setQuery(certificate.code);
                navigate({ to: "/verify", search: { code: certificate.code } });
              }}
              className="mr-2 font-mono underline"
            >
              {certificate.code}
            </button>
          ))}
        </p>

        <div className="mt-8">
          {loading && (
            <div className="card-surface p-8 text-center">
              <Spinner label="Memeriksa bukti di Solana devnet…" />
            </div>
          )}

          {!loading && result?.kind === "demo" && (
            <div className="card-surface p-6">
              <DemoBadge />
              <h2 className="mt-3 text-xl font-semibold">Sertifikat demo</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Data ini berasal dari mock dan tidak memiliki record on-chain.
              </p>
              <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
                <Item label="Kode" value={result.certificate.code} />
                <Item label="Kegiatan" value={result.certificate.offChain.activity} />
              </dl>
            </div>
          )}

          {!loading && result?.kind === "mismatch" && (
            <div className="card-surface border-destructive/30 p-6">
              <h2 className="text-xl font-semibold">Data tidak cocok</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Data lokal tidak cocok dengan Memo yang tercatat di Solana devnet.
              </p>
            </div>
          )}

          {!loading && result?.kind === "not-recorded" && (
            <div className="card-surface border-muted p-6">
              <h2 className="text-xl font-semibold">
                {isFileCheck
                  ? "Belum tercatat, atau file berbeda dari yang diterbitkan"
                  : "Belum tercatat"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {isFileCheck
                  ? "Tidak ditemukan hash file yang cocok pada catatan lokal atau Memo admin di Solana devnet."
                  : "Tidak ditemukan Memo sertifikat yang cocok di Solana devnet."}
              </p>
              {isFileCheck && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Perubahan sekecil satu piksel saja akan menghasilkan hash yang berbeda.
                </p>
              )}
              {result.hash && <p className="mt-4 break-all font-mono text-xs">{result.hash}</p>}
            </div>
          )}

          {!loading && result?.kind === "recorded" && (
            <div className="card-surface overflow-hidden">
              <div className="bg-success-soft p-6">
                <DataLayerBadge layer="on" />
                <h2 className="mt-3 text-xl font-semibold">
                  {result.certificate?.offChain.activity ?? "Bukti hash tercatat"}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {isFileCheck
                    ? "Hash file cocok dengan catatan di blockchain"
                    : "Memo transaksi berhasil dibaca dari Solana devnet."}
                </p>
              </div>
              <dl className="grid gap-4 p-6 text-sm sm:grid-cols-2">
                <Item label="Kode" value={result.certificate?.code ?? result.code} />
                <Item label="Pencatat" value={result.pencatat} mono />
                {result.waktu && <Item label="Waktu tercatat" value={fmtDateTime(result.waktu)} />}
                <div className="sm:col-span-2">
                  <Item label="Hash dokumen" value={result.hash} mono />
                </div>
                <div className="sm:col-span-2">
                  <a
                    className="inline-flex items-center gap-2 text-primary underline"
                    href={`https://explorer.solana.com/tx/${result.signature}?cluster=devnet`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink className="h-4 w-4" /> Open in Explorer
                  </a>
                </div>
              </dl>
            </div>
          )}

          {!loading && result && (
            <JelaskanHasil
              status={
                result.kind === "recorded"
                  ? result.certificate?.onChain.status === "revoked"
                    ? "dicabut"
                    : "valid"
                  : "belum_tercatat"
              }
              kode={
                result.kind === "demo"
                  ? result.certificate.code
                  : result.kind === "recorded"
                    ? (result.certificate?.code ?? result.code)
                    : ""
              }
              tercatatOnchain={result.kind === "recorded"}
              penerbit={result.kind === "recorded" ? result.pencatat : ""}
              waktu={result.kind === "recorded" ? result.waktu : ""}
              hash={
                result.kind === "recorded" ||
                result.kind === "not-recorded" ||
                result.kind === "mismatch"
                  ? (result.hash ?? "")
                  : ""
              }
            />
          )}
        </div>
      </main>
    </div>
  );
}

function Item({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={`mt-1 break-all font-medium ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
}
