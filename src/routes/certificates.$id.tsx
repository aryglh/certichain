import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ChevronDown,
  Copy,
  Pencil,
  RotateCcw,
  Ban,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { DemoBadge, StatusBadge, DataLayerBadge } from "@/components/certichain/StatusBadge";
import { ErrorState, Spinner } from "@/components/certichain/States";
import { CertificateForm } from "@/components/certichain/CertificateForm";
import { PublicHeader } from "@/components/certichain/PublicHeader";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { areDuplicateAdjacentHistoryEntries } from "@/lib/certificate-records";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useStore, fmtDate, fmtDateTime } from "@/lib/store";

export const Route = createFileRoute("/certificates/$id")({
  head: () => ({
    meta: [
      { title: "Detail Sertifikat — CertiChain" },
      {
        name: "description",
        content: "Detail sertifikat dengan pemisahan data on-chain dan off-chain.",
      },
      { property: "og:title", content: "Detail Sertifikat — CertiChain" },
      { property: "og:description", content: "Lihat hash, status, dan detail sertifikat." },
    ],
  }),
  component: Detail,
});

function Detail() {
  const { id } = Route.useParams();
  const { certificates, wallet, ready, setStatus, updateCertificate, audit, verify } = useStore();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [verification, setVerification] = useState<Awaited<ReturnType<typeof verify>> | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [rechecking, setRechecking] = useState(false);
  const [manualRetry, setManualRetry] = useState(0);
  const verifyRef = useRef(verify);
  const cert = certificates.find((c) => c.id === id);
  const certificateCode = cert?.code;
  const certificateSource = cert?.source;
  const isAdmin = wallet?.role === "admin";
  const isOwner = wallet?.role === "student" && cert?.offChain.nim === wallet.studentNim;

  useEffect(() => {
    verifyRef.current = verify;
  }, [verify]);

  useEffect(() => {
    if (!certificateCode || certificateSource !== "devnet") {
      setVerification(null);
      setVerificationError(null);
      setRechecking(false);
      return;
    }

    let active = true;
    setVerification(null);
    setVerificationError(null);
    setRechecking(true);
    void verifyRef
      .current(certificateCode)
      .then((result) => {
        if (active) setVerification(result);
      })
      .catch((error: unknown) => {
        if (active) {
          setVerificationError(
            error instanceof Error ? error.message : "Gagal memverifikasi Memo di devnet.",
          );
        }
      })
      .finally(() => {
        if (active) setRechecking(false);
      });
    return () => {
      active = false;
    };
  }, [certificateCode, certificateSource, manualRetry]);

  useEffect(() => {
    if (ready && !wallet) navigate({ to: "/connect" });
  }, [ready, wallet, navigate]);

  if (!ready || !wallet)
    return (
      <div className="grid min-h-screen place-items-center">
        <Spinner label="Memuat…" />
      </div>
    );

  const back = isAdmin ? "/admin/certificates" : "/student";

  if (!cert || (!isAdmin && !isOwner)) {
    return (
      <div className="min-h-screen">
        <PublicHeader />
        <main className="mx-auto max-w-xl px-4 py-16">
          <ErrorState
            title={cert ? "Akses ditolak" : "Sertifikat tidak ditemukan"}
            description={
              cert ? "Sertifikat ini bukan milik wallet Anda." : "ID sertifikat tidak ada."
            }
            action={
              <Button asChild variant="outline">
                <Link to={back}>Kembali</Link>
              </Button>
            }
          />
        </main>
      </div>
    );
  }

  const certificateHistory = audit.filter((a) => a.code === cert.code);
  const history = certificateHistory
    .filter((entry, index, entries) => {
      const previous = entries[index - 1];
      return !previous || !areDuplicateAdjacentHistoryEntries(previous, entry);
    })
    .slice(0, 8);
  const copy = (t: string) => {
    void navigator.clipboard?.writeText(t);
    toast.success("Disalin");
  };
  const technicalResult = verification && verification.kind !== "demo" ? verification : null;

  return (
    <div className="min-h-screen">
      <PublicHeader />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          to={back}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali
        </Link>

        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm text-muted-foreground">{cert.code}</span>
              {cert.source === "demo" && <DemoBadge />}
              <StatusBadge status={cert.onChain.status} />
            </div>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{cert.offChain.activity}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/verify" search={{ code: cert.code }}>
                <ExternalLink className="h-4 w-4" /> Verifikasi publik
              </Link>
            </Button>
            {isAdmin && cert.source === "demo" && (
              <>
                <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                  <Pencil className="h-4 w-4" /> Ubah
                </Button>
                {cert.onChain.status === "valid" ? (
                  <Button variant="destructive" size="sm" onClick={() => setConfirm(true)}>
                    <Ban className="h-4 w-4" /> Cabut
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => {
                      setStatus(cert.id, "valid");
                      toast.success("Status dipulihkan");
                    }}
                  >
                    <RotateCcw className="h-4 w-4" /> Pulihkan
                  </Button>
                )}
              </>
            )}
          </div>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <section className="card-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Bukti blockchain</h2>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {cert.source === "demo" ? (
                  <DemoBadge />
                ) : verification?.kind === "recorded" ? (
                  <DataLayerBadge layer="on" />
                ) : verification || verificationError ? (
                  <DataLayerBadge layer="off" />
                ) : null}
                {isAdmin && cert.source === "devnet" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={rechecking}
                    onClick={() => setManualRetry((retry) => retry + 1)}
                  >
                    <RefreshCw className={`h-4 w-4 ${rechecking ? "animate-spin" : ""}`} />
                    Verifikasi ulang
                  </Button>
                )}
              </div>
            </div>
            {cert.source === "demo" ? (
              <p className="mt-2 text-sm text-muted-foreground">
                Sertifikat demo. Hash dan transaksi simulasi ini tidak tercatat di Solana.
              </p>
            ) : verification?.kind === "recorded" ? (
              <>
                <p className="mt-1 text-xs text-muted-foreground">
                  Memo transaksi berhasil diverifikasi di Solana devnet.
                </p>
                <dl className="mt-4 space-y-3 text-sm">
                  <Mono k="Hash dokumen" v={verification.hash} onCopy={copy} />
                  {verification.waktu && (
                    <div>
                      <dt className="text-xs text-muted-foreground">Waktu tercatat</dt>
                      <dd className="mt-1">{fmtDateTime(verification.waktu)}</dd>
                    </div>
                  )}
                  <Mono k="Pencatat" v={verification.pencatat} onCopy={copy} />
                  <Mono k="Tx signature" v={verification.signature} onCopy={copy} />
                  <div className="flex flex-wrap gap-3">
                    <a
                      className="inline-flex items-center gap-1 text-primary underline"
                      href={`https://explorer.solana.com/tx/${verification.signature}?cluster=devnet`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Buka transaksi
                    </a>
                  </div>
                </dl>
              </>
            ) : verification?.kind === "mismatch" ? (
              <p className="mt-2 text-sm text-destructive">{verification.reason}</p>
            ) : verification?.kind === "not-recorded" ? (
              <p className="mt-2 text-sm text-muted-foreground">{verification.reason}</p>
            ) : verificationError ? (
              <p role="alert" className="mt-2 text-sm text-destructive">
                {verificationError}
              </p>
            ) : (
              <Spinner label="Memverifikasi Memo di devnet…" />
            )}
            {isAdmin && cert.source === "devnet" && (
              <Collapsible className="mt-4 border-t pt-3">
                <CollapsibleTrigger className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground">
                  Detail teknis
                  <ChevronDown className="h-4 w-4" />
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <dl className="mt-4 space-y-3 text-sm">
                    <TechnicalValue label="Signature transaksi" value={cert.onChain.txSignature} />
                    <TechnicalValue
                      label="Memo yang diharapkan"
                      value={technicalResult?.expectedMemo ?? cert.memo ?? "Belum tersedia"}
                    />
                    <TechnicalValue
                      label="Memo dari devnet"
                      value={technicalResult?.memoRead ?? "Tidak ditemukan"}
                    />
                    <TechnicalValue
                      label="Kode alasan"
                      value={
                        technicalResult?.reasonCode ?? (verificationError ? "rpc-error" : "pending")
                      }
                    />
                  </dl>
                </CollapsibleContent>
              </Collapsible>
            )}
          </section>
          <section className="card-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Detail sertifikat</h2>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Disimpan di database kampus (dummy).
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <KV k="Nama" v={cert.offChain.studentName} />
              <KV k="NIM" v={cert.offChain.nim} mono />
              <KV k="Peran" v={cert.offChain.role} />
              <KV k="Tanggal" v={fmtDate(cert.offChain.eventDate)} />
              <div className="col-span-2">
                <KV k="Penyelenggara" v={cert.offChain.organizer} />
              </div>
              <div className="col-span-2">
                <KV k="Deskripsi" v={cert.offChain.description} />
              </div>
            </dl>
          </section>
        </div>

        <section className="card-surface mt-4 p-5">
          <h2 className="font-semibold">Riwayat</h2>
          <ol className="mt-3 space-y-2 text-sm">
            {history.map((h) => (
              <li key={h.id} className="flex justify-between gap-3">
                <span>{h.note}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{fmtDateTime(h.at)}</span>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Ubah sertifikat</DialogTitle>
          </DialogHeader>
          <CertificateForm
            initial={cert.offChain as never}
            submitLabel="Simpan & perbarui hash"
            onSubmit={(d) => {
              try {
                updateCertificate(cert.id, d);
                toast.success("Sertifikat diperbarui");
                setEditing(false);
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cabut sertifikat {cert.code}?</AlertDialogTitle>
            <AlertDialogDescription>
              Status on-chain akan berubah menjadi Dicabut dan verifikasi publik akan menampilkan
              status ini.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setStatus(cert.id, "revoked");
                toast.success("Sertifikat dicabut");
              }}
            >
              Cabut
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function KV({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{k}</dt>
      <dd className={`mt-1 font-medium ${mono ? "font-mono" : ""}`}>{v}</dd>
    </div>
  );
}

function TechnicalValue({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 break-all font-mono text-xs">{value}</dd>
    </div>
  );
}

function Mono({ k, v, onCopy }: { k: string; v: string; onCopy: (t: string) => void }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{k}</dt>
      <dd className="mt-1 flex items-start gap-2">
        <span className="break-all font-mono text-xs">{v}</span>
        <button
          onClick={() => onCopy(v)}
          aria-label={`Salin ${k}`}
          className="shrink-0 text-muted-foreground hover:text-foreground"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
      </dd>
    </div>
  );
}
