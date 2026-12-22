import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Copy, ExternalLink, FileText, PlusCircle, Search } from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/certichain/DashboardShell";
import { DemoBadge, StatusBadge } from "@/components/certichain/StatusBadge";
import { EmptyState } from "@/components/certichain/States";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useStore, fmtDate } from "@/lib/store";
import { getCertificateFile, type StoredCertificateFile } from "@/lib/certificate-file-storage";

export const Route = createFileRoute("/admin/certificates/")({
  head: () => ({
    meta: [
      { title: "Daftar Sertifikat — CertiChain" },
      {
        name: "description",
        content: "Cari, filter, dan kelola seluruh sertifikat yang diterbitkan.",
      },
      { property: "og:title", content: "Daftar Sertifikat — CertiChain" },
      { property: "og:description", content: "Kelola sertifikat kampus." },
    ],
  }),
  component: CertList,
});

type F = "all" | "valid" | "revoked";

function CertList() {
  const { certificates } = useStore();
  const [q, setQ] = useState("");
  const [f, setF] = useState<F>("all");
  const [previewFile, setPreviewFile] = useState<StoredCertificateFile | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!previewFile || previewFile.type === "application/pdf") {
      setPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(previewFile.blob);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [previewFile]);

  const copySignature = async (signature: string) => {
    try {
      await navigator.clipboard.writeText(signature);
      toast.success("Signature transaksi disalin");
    } catch {
      toast.error("Gagal menyalin signature transaksi.");
    }
  };
  const viewFile = async (hash: string | undefined, type: string | undefined) => {
    if (!hash) {
      toast.error("File tidak tersedia di browser ini");
      return;
    }

    const pdfWindow = type === "application/pdf" ? window.open("", "_blank") : null;
    try {
      const file = await getCertificateFile(hash);
      if (!file) {
        pdfWindow?.close();
        toast.error("File tidak tersedia di browser ini");
        return;
      }

      if (file.type === "application/pdf") {
        if (!pdfWindow) {
          toast.error("Izinkan pop-up untuk membuka file PDF.");
          return;
        }
        const url = URL.createObjectURL(file.blob);
        pdfWindow.opener = null;
        pdfWindow.location.href = url;
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } else {
        pdfWindow?.close();
        setPreviewFile(file);
      }
    } catch (error) {
      pdfWindow?.close();
      toast.error(
        error instanceof Error ? error.message : "Penyimpanan file browser tidak tersedia.",
      );
    }
  };
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return certificates.filter(
      (c) =>
        (f === "all" || c.onChain.status === f) &&
        (!s ||
          [c.code, c.offChain.studentName, c.offChain.nim, c.offChain.activity].some((x) =>
            x.toLowerCase().includes(s),
          )),
    );
  }, [certificates, q, f]);

  return (
    <DashboardShell
      role="admin"
      title="Sertifikat"
      subtitle={`${certificates.length} sertifikat tercatat`}
      actions={
        <Button asChild>
          <Link to="/admin/certificates/new">
            <PlusCircle className="h-4 w-4" /> Terbitkan
          </Link>
        </Button>
      }
    >
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari kode, nama, NIM, kegiatan…"
            className="pl-9"
          />
        </div>
        <div className="flex rounded-lg border bg-card p-1">
          {(["all", "valid", "revoked"] as F[]).map((k) => (
            <button
              key={k}
              onClick={() => setF(k)}
              className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium ${f === k ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              {k === "all" ? "Semua" : k === "valid" ? "Valid" : "Dicabut"}
            </button>
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <EmptyState title="Tidak ada sertifikat" description="Coba ubah kata kunci atau filter." />
      ) : (
        <>
          <div className="card-surface hidden overflow-hidden md:block">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Penerima</th>
                  <th className="px-4 py-3">Kegiatan</th>
                  <th className="px-4 py-3">File sertifikat</th>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Transaksi</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {list.map((c) => (
                  <tr key={c.code} className="hover:bg-muted/50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Link
                          to="/certificates/$id"
                          params={{ id: c.id }}
                          className="font-mono text-primary hover:underline"
                        >
                          {c.code}
                        </Link>
                        {c.source === "demo" && <DemoBadge />}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{c.offChain.studentName}</div>
                      <div className="font-mono text-xs text-muted-foreground">
                        {c.offChain.nim}
                      </div>
                    </td>
                    <td className="px-4 py-3">{c.offChain.activity}</td>
                    <td className="px-4 py-3">
                      {c.fileName ? (
                        <div>
                          <p className="max-w-40 break-all text-xs">{c.fileName}</p>
                          <p className="text-xs text-muted-foreground">{c.fileType}</p>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="mt-2"
                            onClick={() => void viewFile(c.fileHash, c.fileType)}
                          >
                            <FileText className="h-3.5 w-3.5" /> Lihat file
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">{fmtDate(c.offChain.eventDate)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={c.onChain.status} />
                    </td>
                    <td className="px-4 py-3">
                      {c.source === "devnet" ? (
                        <div className="flex items-center gap-3">
                          <a
                            className="inline-flex items-center gap-1 text-primary underline"
                            href={`https://explorer.solana.com/tx/${c.onChain.txSignature}?cluster=devnet`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> Explorer
                          </a>
                          <button
                            type="button"
                            onClick={() => void copySignature(c.onChain.txSignature)}
                            aria-label={`Salin signature ${c.code}`}
                            className="text-muted-foreground hover:text-foreground"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <DemoBadge />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-3 md:hidden">
            {list.map((c) => (
              <li key={c.code}>
                <div className="card-surface p-4">
                  <Link to="/certificates/$id" params={{ id: c.id }} className="block">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 font-mono text-xs text-primary">
                        {c.code} {c.source === "demo" && <DemoBadge />}
                      </span>
                      <StatusBadge status={c.onChain.status} />
                    </div>
                    <p className="mt-2 font-semibold">{c.offChain.activity}</p>
                    <p className="text-sm text-muted-foreground">
                      {c.offChain.studentName} · {fmtDate(c.offChain.eventDate)}
                    </p>
                  </Link>
                  {c.fileName && (
                    <div className="mt-3 border-t pt-3">
                      <p className="break-all text-sm font-medium">{c.fileName}</p>
                      <p className="text-xs text-muted-foreground">{c.fileType}</p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="mt-2"
                        onClick={() => void viewFile(c.fileHash, c.fileType)}
                      >
                        <FileText className="h-3.5 w-3.5" /> Lihat file
                      </Button>
                    </div>
                  )}
                  {c.source === "devnet" && (
                    <div className="mt-3 flex items-center gap-4 text-sm">
                      <a
                        className="inline-flex items-center gap-1 text-primary underline"
                        href={`https://explorer.solana.com/tx/${c.onChain.txSignature}?cluster=devnet`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> Explorer
                      </a>
                      <button
                        type="button"
                        onClick={() => void copySignature(c.onChain.txSignature)}
                        className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                      >
                        <Copy className="h-3.5 w-3.5" /> Salin signature
                      </button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <Dialog
        open={previewFile !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewFile(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{previewFile?.name ?? "Pratinjau file sertifikat"}</DialogTitle>
          </DialogHeader>
          {previewUrl && (
            <img
              src={previewUrl}
              alt={previewFile?.name ?? "Pratinjau sertifikat"}
              className="max-h-[70vh] w-full object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
