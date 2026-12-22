import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Building2, GraduationCap, ShieldCheck, Link2, Database, Lock } from "lucide-react";
import { PublicHeader } from "@/components/certichain/PublicHeader";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/certichain/StatusBadge";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CertiChain — Sertifikat Kampus Terverifikasi On-chain" },
      { name: "description", content: "Admin menerbitkan, mahasiswa menyimpan, publik memverifikasi. Sertifikat kegiatan kampus dengan bukti hash di Solana devnet (simulasi)." },
      { property: "og:title", content: "CertiChain — Sertifikat Kampus Terverifikasi" },
      { property: "og:description", content: "Verifikasi keaslian sertifikat kampus cukup dengan kode atau hash." },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <div className="min-h-screen">
      <PublicHeader />
      <section className="relative overflow-hidden bg-ink-gradient text-ink-foreground">
        <div className="grid-lines absolute inset-0" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:py-24">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-ink-foreground/20 px-3 py-1 font-mono text-xs">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" /> Solana devnet · simulasi
            </p>
            <h1 className="mt-6 text-4xl font-bold leading-[1.05] sm:text-5xl lg:text-6xl">
              Sertifikat kampus yang <span className="text-accent">bisa dibuktikan</span>.
            </h1>
            <p className="mt-5 max-w-lg text-base text-ink-foreground/75 sm:text-lg">
              Admin menerbitkan, mahasiswa menyimpan, dan siapa pun dapat memverifikasi keaslian sertifikat hanya dengan kode atau hash.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="bg-accent text-accent-foreground hover:bg-accent/90">
                <Link to="/verify">Verifikasi sertifikat <ArrowRight className="h-4 w-4" /></Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="border-ink-foreground/30 bg-transparent text-ink-foreground hover:bg-ink-foreground/10 hover:text-ink-foreground">
                <Link to="/connect">Connect wallet</Link>
              </Button>
            </div>
          </div>

          <div className="card-surface self-center p-5 text-card-foreground">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-muted-foreground">CC-2026-0A1B</span>
              <StatusBadge status="valid" />
            </div>
            <h3 className="mt-4 text-xl font-semibold">Hackathon Kampus 2026</h3>
            <p className="text-sm text-muted-foreground">Peserta · BEM Universitas Contoh</p>
            <div className="mt-5 space-y-2 rounded-lg bg-muted p-3 font-mono text-[11px]">
              <Row k="hash" v="9f2c…e81a" />
              <Row k="issuer" v="AdmN…kUaPc" />
              <Row k="timestamp" v="2026-09-03 09:00" />
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-2xl font-bold sm:text-3xl">Satu sistem, tiga peran</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            { Icon: Building2, t: "Admin kampus", d: "Terbitkan, ubah, dan cabut sertifikat. Semua tercatat di audit trail." },
            { Icon: GraduationCap, t: "Mahasiswa", d: "Lihat dan unduh daftar sertifikat milik sendiri—hanya milik sendiri." },
            { Icon: ShieldCheck, t: "Publik / verifier", d: "Cek status Valid, Tidak Valid, atau Dicabut tanpa login." },
          ].map(({ Icon, t, d }) => (
            <div key={t} className="card-surface p-6">
              <Icon className="h-6 w-6 text-primary" />
              <h3 className="mt-4 text-lg font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{d}</p>
            </div>
          ))}
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          <Info Icon={Link2} cls="text-onchain" t="On-chain" d="Hash dokumen, status, timestamp, dan public key penerbit." />
          <Info Icon={Database} cls="text-offchain" t="Off-chain" d="Nama, NIM, dan detail kegiatan—tidak pernah ditulis ke blockchain." />
          <Info Icon={Lock} cls="text-foreground" t="Aman" d="Tidak pernah meminta private key atau seed phrase. Semua data dummy." />
        </div>
      </section>

      <footer className="border-t py-8 text-center text-xs text-muted-foreground">CertiChain · prototipe dengan data dummy</footer>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between"><span className="text-muted-foreground">{k}</span><span>{v}</span></div>;
}

function Info({ Icon, cls, t, d }: { Icon: typeof Link2; cls: string; t: string; d: string }) {
  return (
    <div className="flex gap-3 border-l-2 pl-4">
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${cls}`} />
      <div><p className="font-semibold">{t}</p><p className="text-sm text-muted-foreground">{d}</p></div>
    </div>
  );
}
