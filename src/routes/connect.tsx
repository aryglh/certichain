import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import {
  Building2,
  Check,
  GraduationCap,
  ShieldAlert,
  Wallet,
  Loader2,
  LogOut,
} from "lucide-react";
import { toast } from "sonner";
import { PublicHeader } from "@/components/certichain/PublicHeader";
import { DEMO_WALLETS, type DemoWallet } from "@/mocks/data";
import { useStore, shortKey } from "@/lib/store";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/connect")({
  validateSearch: z.object({ denied: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Connect Wallet — CertiChain" },
      {
        name: "description",
        content: "Hubungkan wallet Phantom atau pilih wallet demo untuk mengakses CertiChain.",
      },
      { property: "og:title", content: "Connect Wallet — CertiChain" },
      {
        property: "og:description",
        content: "Hubungkan wallet Phantom atau gunakan wallet demo CertiChain.",
      },
    ],
  }),
  component: ConnectPage,
});

function ConnectPage() {
  const { denied } = Route.useSearch();
  const { connect, connectExternal, disconnect, wallet } = useStore();
  const {
    wallets,
    wallet: selectedWallet,
    publicKey,
    connected,
    connecting,
    select,
    connect: connectAdapter,
    disconnect: disconnectAdapter,
  } = useWallet();
  const navigate = useNavigate();
  const [pending, setPending] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const phantomWallet = wallets.find(({ adapter }) => adapter.name === "Phantom");

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!selectedWallet && phantomWallet) select(phantomWallet.adapter.name);
  }, [phantomWallet, select, selectedWallet]);

  useEffect(() => {
    if (!connected || !publicKey) return;
    const connectedWallet = connectExternal(publicKey.toBase58());
    toast.success("Wallet Phantom berhasil dihubungkan");
    if (connectedWallet.role !== "public") {
      navigate({ to: connectedWallet.role === "admin" ? "/admin" : "/student" });
    }
  }, [connectExternal, connected, navigate, publicKey]);

  const connectPhantom = async () => {
    if (!phantomWallet || phantomWallet.readyState !== WalletReadyState.Installed) {
      toast.error("Phantom belum terpasang. Instal ekstensi Phantom untuk melanjutkan.");
      return;
    }

    setPending("phantom");
    try {
      if (selectedWallet?.adapter.name !== phantomWallet.adapter.name) {
        select(phantomWallet.adapter.name);
      }
      await connectAdapter();
    } catch (e) {
      const error = e as Error & { code?: number };
      if (error.code === 4001) {
        toast.info("Permintaan koneksi Phantom dibatalkan.");
      } else {
        toast.error(error.message || "Gagal menghubungkan Phantom.");
      }
    } finally {
      setPending(null);
    }
  };

  const disconnectPhantom = async () => {
    try {
      await disconnectAdapter();
      disconnect();
    } catch (e) {
      toast.error((e as Error).message || "Gagal memutuskan koneksi Phantom.");
    }
  };

  const pick = async (w: DemoWallet) => {
    setPending(w.publicKey);
    try {
      await connect(w);
      toast.success(`Terhubung sebagai ${w.role === "admin" ? "Admin" : "Mahasiswa"}`);
      navigate({ to: w.role === "admin" ? "/admin" : "/student" });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="min-h-screen">
      <PublicHeader />
      <main className="mx-auto max-w-xl px-4 py-12 sm:py-16">
        <Wallet className="h-8 w-8 text-primary" />
        <h1 className="mt-4 text-3xl font-bold">Connect wallet</h1>
        <p className="mt-2 text-muted-foreground">
          Hubungkan wallet Phantom atau pilih wallet demo. Akses admin dan mahasiswa hanya tersedia
          untuk wallet yang terdaftar.
        </p>

        {denied && (
          <div
            role="alert"
            className="mt-6 flex gap-3 rounded-lg border border-destructive/30 bg-danger-soft p-4 text-sm"
          >
            <ShieldAlert className="h-5 w-5 shrink-0 text-destructive" />
            <p>
              Wallet {wallet ? <span className="font-mono">{shortKey(wallet.publicKey)}</span> : ""}{" "}
              tidak punya akses ke halaman {denied === "admin" ? "admin" : "mahasiswa"}. Pilih
              wallet lain.
            </p>
          </div>
        )}

        <section className="mt-8 rounded-xl border p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold">Hubungkan dengan Phantom</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Gunakan wallet Solana Anda. Tidak ada transaksi yang akan ditandatangani.
              </p>
            </div>
            {connected && publicKey ? (
              <Button variant="outline" onClick={() => void disconnectPhantom()}>
                <Check className="h-4 w-4" />
                Terhubung · {shortKey(publicKey.toBase58())}
                <LogOut className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                onClick={connectPhantom}
                disabled={
                  !hydrated ||
                  pending !== null ||
                  connecting ||
                  !selectedWallet ||
                  selectedWallet.adapter.name !== phantomWallet?.adapter.name
                }
              >
                {pending === "phantom" || connecting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wallet className="h-4 w-4" />
                )}
                {pending === "phantom" || connecting ? "Menghubungkan…" : "Connect Phantom"}
              </Button>
            )}
          </div>
          {connected && publicKey && (
            <p className="mt-3 font-mono text-xs text-muted-foreground">{publicKey.toBase58()}</p>
          )}
          {connected && wallet?.role === "public" && (
            <p className="mt-3 text-xs text-muted-foreground">
              Wallet terhubung, tetapi belum terdaftar untuk akses dashboard. Anda tetap dapat
              memverifikasi sertifikat secara publik.
            </p>
          )}
        </section>

        <div className="my-8 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          {" ATAU PILIH WALLET DEMO "}
          <span className="h-px flex-1 bg-border" />
        </div>

        <ul className="mt-8 space-y-3">
          {DEMO_WALLETS.map((w) => {
            const Icon = w.role === "admin" ? Building2 : GraduationCap;
            const active = wallet?.publicKey === w.publicKey;
            return (
              <li key={w.publicKey}>
                <button
                  onClick={() => pick(w)}
                  disabled={!!pending}
                  className="card-surface flex w-full items-center gap-4 p-4 text-left transition hover:border-primary disabled:opacity-60"
                >
                  <span className="grid h-10 w-10 place-items-center rounded-lg bg-secondary">
                    <Icon className="h-5 w-5 text-primary" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{w.label}</span>
                    <span className="block truncate font-mono text-xs text-muted-foreground">
                      {shortKey(w.publicKey, 8)}
                    </span>
                  </span>
                  {pending === w.publicKey ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                      {active ? "Terhubung" : w.role === "admin" ? "Admin" : "Mahasiswa"}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        <p className="mt-8 rounded-lg bg-muted p-4 text-xs text-muted-foreground">
          🔒 CertiChain <strong>tidak pernah</strong> meminta private key atau seed phrase. Publik
          bisa memverifikasi sertifikat tanpa wallet.
        </p>
      </main>
    </div>
  );
}
