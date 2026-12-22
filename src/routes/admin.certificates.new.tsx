import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { clusterApiUrl, Connection } from "@solana/web3.js";
import { DashboardShell } from "@/components/certichain/DashboardShell";
import { CertificateForm } from "@/components/certichain/CertificateForm";
import { Button } from "@/components/ui/button";
import { DEMO_WALLETS } from "@/mocks/data";
import { useStore, type IssuedCertificate, type IssueProgress } from "@/lib/store";

export const Route = createFileRoute("/admin/certificates/new")({
  head: () => ({
    meta: [
      { title: "Terbitkan Sertifikat — CertiChain" },
      { name: "description", content: "Catat bukti hash sertifikat di Solana devnet." },
      { property: "og:title", content: "Terbitkan Sertifikat — CertiChain" },
      { property: "og:description", content: "Catat bukti hash sertifikat di Solana devnet." },
    ],
  }),
  component: NewCert,
});

function NewCert() {
  const { issueCertificate, wallet: storeWallet, certificates } = useStore();
  const { connection } = useConnection();
  const { connected, publicKey, wallet: adapterWallet } = useWallet();
  const [issued, setIssued] = useState<IssuedCertificate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<IssueProgress | "error" | null>(null);
  const [balanceLamports, setBalanceLamports] = useState<number | null>(null);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [isDevnet, setIsDevnet] = useState<boolean | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const isRegisteredAdmin = Boolean(
    connected &&
    publicKey &&
    adapterWallet?.adapter.name === "Phantom" &&
    storeWallet?.role === "admin" &&
    storeWallet.publicKey === publicKey.toBase58() &&
    DEMO_WALLETS.some(
      (knownWallet) =>
        knownWallet.publicKey === publicKey.toBase58() && knownWallet.role === "admin",
    ),
  );
  const phaseLabels: Record<IssueProgress, string> = {
    preparing: "Menyiapkan sertifikat dan memeriksa devnet…",
    "waiting-for-approval": "Menunggu persetujuan transaksi di Phantom…",
    confirming: "Mengonfirmasi transaksi di devnet…",
    success: "Sertifikat berhasil dicatat di devnet.",
  };

  useEffect(() => {
    let active = true;
    const devnetConnection = new Connection(clusterApiUrl("devnet"), "confirmed");
    setIsDevnet(null);
    setNetworkError(null);
    void Promise.all([connection.getGenesisHash(), devnetConnection.getGenesisHash()])
      .then(([activeGenesisHash, devnetGenesisHash]) => {
        if (active) {
          setIsDevnet(activeGenesisHash === devnetGenesisHash);
        }
      })
      .catch((networkCheckError: unknown) => {
        if (active) {
          setIsDevnet(false);
          setNetworkError(
            networkCheckError instanceof Error
              ? networkCheckError.message
              : "Tidak dapat memastikan jaringan Solana.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [connection]);

  useEffect(() => {
    let active = true;
    if (!isRegisteredAdmin || !publicKey) {
      setBalanceLamports(null);
      setBalanceError(null);
      return () => {
        active = false;
      };
    }

    setBalanceLamports(null);
    setBalanceError(null);
    void connection
      .getBalance(publicKey, "confirmed")
      .then((balance) => {
        if (active) setBalanceLamports(balance);
      })
      .catch((balanceCheckError: unknown) => {
        if (active) {
          setBalanceError(
            balanceCheckError instanceof Error
              ? balanceCheckError.message
              : "Gagal memeriksa saldo SOL devnet.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [connection, isRegisteredAdmin, publicKey]);

  const submitDisabled =
    !isRegisteredAdmin ||
    isDevnet !== true ||
    balanceLamports === null ||
    balanceLamports <= 0 ||
    balanceError !== null ||
    networkError !== null;

  const copySignature = async () => {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.certificate.onChain.txSignature);
      toast.success("Signature transaksi disalin");
    } catch {
      toast.error("Gagal menyalin signature transaksi.");
    }
  };

  return (
    <DashboardShell
      role="admin"
      title="Terbitkan sertifikat"
      subtitle="Data sertifikat disimpan lokal; hanya kode dan hash yang dicatat di Solana devnet."
    >
      <p className="mb-5 text-sm text-muted-foreground">
        Transaksi Memo hanya memuat kode dan hash. Pastikan Phantom dan RPC menggunakan jaringan
        Devnet.
      </p>

      {networkError && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          Tidak dapat memastikan jaringan Devnet: {networkError}
        </p>
      )}
      {isDevnet === false && !networkError && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          RPC aktif bukan Solana Devnet. Ganti jaringan Phantom/RPC ke Devnet sebelum menerbitkan.
        </p>
      )}
      {!isRegisteredAdmin && (
        <p className="mb-4 text-sm text-muted-foreground">
          Hubungkan Phantom dengan wallet admin terdaftar untuk menerbitkan sertifikat.
        </p>
      )}
      {isRegisteredAdmin && balanceLamports === null && !balanceError && (
        <p className="mb-4 text-sm text-muted-foreground">Memeriksa saldo SOL devnet…</p>
      )}
      {balanceError && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          Gagal memeriksa saldo SOL devnet: {balanceError}
        </p>
      )}
      {isRegisteredAdmin && balanceLamports === 0 && (
        <p className="mb-4 text-sm text-muted-foreground">
          Wallet tidak memiliki SOL devnet. Ambil SOL dari{" "}
          <a
            className="underline"
            href="https://faucet.solana.com"
            target="_blank"
            rel="noreferrer"
          >
            faucet.solana.com
          </a>
          .
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-lg border border-destructive/30 bg-danger-soft p-4 text-sm"
        >
          {error}
        </div>
      )}

      {issued && (
        <section
          className="mb-5 rounded-lg border border-success/30 bg-success-soft p-5"
          aria-live="polite"
        >
          <h2 className="font-semibold">Bukti sertifikat berhasil dicatat di devnet</h2>
          <p className="mt-2 break-all font-mono text-xs">
            {issued.certificate.onChain.txSignature}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline">
              <a
                href={`https://explorer.solana.com/tx/${issued.certificate.onChain.txSignature}?cluster=devnet`}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink className="h-4 w-4" /> Buka transaksi
              </a>
            </Button>
            <Button size="sm" variant="outline" onClick={() => void copySignature()}>
              Salin signature
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/verify" search={{ code: issued.certificate.code }}>
                Verifikasi sertifikat
              </Link>
            </Button>
          </div>
        </section>
      )}

      {phase && phase !== "error" && (
        <p className="mb-4 text-sm text-muted-foreground" role="status">
          {phaseLabels[phase]}
        </p>
      )}

      <CertificateForm
        requireFile
        existingFileHashes={certificates.flatMap((certificate) =>
          certificate.fileHash ? [{ hash: certificate.fileHash, code: certificate.code }] : [],
        )}
        submitLabel="Terbitkan & catat di devnet"
        submitDisabled={submitDisabled}
        {...(phase && phase !== "error" ? { submitStatus: phaseLabels[phase] } : {})}
        onSubmit={async (data, file) => {
          setError(null);
          setIssued(null);
          setPhase("preparing");
          try {
            if (!file) throw new Error("File sertifikat wajib diisi");
            const result = await issueCertificate(data, file, setPhase);
            setIssued(result);
            toast.success(`Sertifikat ${result.certificate.code} tercatat di devnet`);
          } catch (issueError) {
            const message =
              issueError instanceof Error ? issueError.message : "Gagal mencatat sertifikat.";
            setError(message);
            setPhase("error");
            toast.error(message);
          }
        }}
      />
    </DashboardShell>
  );
}
