import { createFileRoute, Link } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { DashboardShell } from "@/components/certichain/DashboardShell";
import { DemoBadge, StatusBadge } from "@/components/certichain/StatusBadge";
import { EmptyState } from "@/components/certichain/States";
import { Button } from "@/components/ui/button";
import { useStore, fmtDate } from "@/lib/store";

export const Route = createFileRoute("/student")({
  head: () => ({
    meta: [
      { title: "Sertifikat Saya — CertiChain" },
      { name: "description", content: "Lihat dan unduh daftar sertifikat kegiatan milik Anda." },
      { property: "og:title", content: "Sertifikat Saya — CertiChain" },
      { property: "og:description", content: "Dashboard mahasiswa CertiChain." },
    ],
  }),
  component: StudentDash,
});

function StudentDash() {
  const { certificates, wallet } = useStore();
  // Only certificates belonging to the connected student wallet
  const mine = certificates.filter((c) => wallet?.studentNim && c.offChain.nim === wallet.studentNim);

  const download = () => {
    const rows = [["kode", "kegiatan", "peran", "tanggal", "status", "hash"], ...mine.map((c) => [c.code, c.offChain.activity, c.offChain.role, c.offChain.eventDate, c.onChain.status, c.onChain.hash])];
    const csv = rows.map((r) => r.map((x) => `"${x.replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = `sertifikat-${wallet?.studentNim}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardShell role="student" title="Sertifikat saya" subtitle={wallet?.label}
      actions={mine.length > 0 && <Button variant="outline" onClick={download}><Download className="h-4 w-4" /> Unduh daftar (CSV)</Button>}>
      {mine.length === 0 ? (
        <EmptyState title="Belum ada sertifikat" description="Sertifikat yang diterbitkan untuk NIM Anda akan muncul di sini." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {mine.map((c) => (
            <Link key={c.id} to="/certificates/$id" params={{ id: c.id }} className="card-surface flex flex-col p-5 transition hover:border-primary">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
                  {c.code} {c.source === "demo" && <DemoBadge />}
                </span>
                <StatusBadge status={c.onChain.status} />
              </div>
              <h3 className="mt-4 text-lg font-semibold leading-snug">{c.offChain.activity}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{c.offChain.role} · {fmtDate(c.offChain.eventDate)}</p>
              <p className="mt-4 truncate font-mono text-[11px] text-muted-foreground">#{c.onChain.hash}</p>
            </Link>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
