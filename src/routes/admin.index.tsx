import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { FileBadge, CheckCircle2, MinusCircle, ScanSearch, PlusCircle } from "lucide-react";
import { DashboardShell } from "@/components/certichain/DashboardShell";
import { EmptyState } from "@/components/certichain/States";
import { Button } from "@/components/ui/button";
import { useStore, fmtDateTime, shortKey } from "@/lib/store";
import type { AuditAction } from "@/mocks/data";

export const Route = createFileRoute("/admin/")({
  head: () => ({
    meta: [
      { title: "Dashboard Admin — CertiChain" },
      { name: "description", content: "Statistik penerbitan, status, dan verifikasi sertifikat kampus." },
      { property: "og:title", content: "Dashboard Admin — CertiChain" },
      { property: "og:description", content: "Ringkasan sertifikat dan audit trail." },
    ],
  }),
  component: AdminDashboard,
});

const ACTION_LABEL: Record<AuditAction, { t: string; cls: string }> = {
  issue: { t: "Terbit", cls: "bg-onchain-soft text-onchain" },
  update: { t: "Ubah", cls: "bg-offchain-soft text-offchain" },
  revoke: { t: "Cabut", cls: "bg-revoked-soft text-revoked" },
  restore: { t: "Pulih", cls: "bg-success-soft text-success" },
  verify: { t: "Verifikasi", cls: "bg-secondary text-secondary-foreground" },
};

function AdminDashboard() {
  const { certificates, audit, verifyCount } = useStore();
  const valid = certificates.filter((c) => c.onChain.status === "valid").length;
  const revoked = certificates.length - valid;

  const monthly = useMemo(() => {
    const m = new Map<string, number>();
    certificates.forEach((c) => {
      const k = c.offChain.eventDate.slice(0, 7);
      m.set(k, (m.get(k) ?? 0) + 1);
    });
    return [...m.entries()].sort().map(([k, v]) => ({ month: new Date(k + "-01").toLocaleDateString("id-ID", { month: "short" }), total: v }));
  }, [certificates]);

  const pie = [
    { name: "Valid", value: valid, color: "var(--success)" },
    { name: "Dicabut", value: revoked, color: "var(--revoked)" },
  ];

  return (
    <DashboardShell
      role="admin"
      title="Dashboard"
      subtitle="Ringkasan sertifikat yang diterbitkan kampus"
      actions={<Button asChild><Link to="/admin/certificates/new"><PlusCircle className="h-4 w-4" /> Terbitkan</Link></Button>}
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat Icon={FileBadge} label="Total sertifikat" value={certificates.length} cls="text-primary" />
        <Stat Icon={CheckCircle2} label="Valid" value={valid} cls="text-success" />
        <Stat Icon={MinusCircle} label="Dicabut" value={revoked} cls="text-revoked" />
        <Stat Icon={ScanSearch} label="Verifikasi" value={verifyCount} cls="text-offchain" />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="card-surface p-5">
          <h2 className="font-semibold">Penerbitan per bulan</h2>
          <div className="mt-4 h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={28} />
                <Tooltip cursor={{ fill: "var(--muted)" }} />
                <Bar dataKey="total" name="Sertifikat" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card-surface p-5">
          <h2 className="font-semibold">Status</h2>
          <div className="mt-4 h-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pie} dataKey="value" innerRadius={50} outerRadius={80} paddingAngle={3}>
                  {pie.map((p) => <Cell key={p.name} fill={p.color} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-center gap-4 text-xs">
            {pie.map((p) => <span key={p.name} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />{p.name} ({p.value})</span>)}
          </div>
        </div>
      </div>

      <div className="card-surface mt-6 p-5">
        <h2 className="font-semibold">Audit trail</h2>
        {audit.length === 0 ? <div className="mt-4"><EmptyState title="Belum ada aktivitas" /></div> : (
          <ol className="mt-4 divide-y">
            {audit.slice(0, 12).map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-sm">
                <span className={`w-20 rounded-md px-2 py-0.5 text-center text-xs font-semibold ${ACTION_LABEL[a.action].cls}`}>{ACTION_LABEL[a.action].t}</span>
                <span className="font-mono text-xs">{a.code}</span>
                <span className="flex-1 text-muted-foreground">{a.note}</span>
                <span className="font-mono text-xs text-muted-foreground">{a.actor === "publik" ? "publik" : shortKey(a.actor)}</span>
                <span className="text-xs text-muted-foreground">{fmtDateTime(a.at)}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </DashboardShell>
  );
}

function Stat({ Icon, label, value, cls }: { Icon: typeof FileBadge; label: string; value: number; cls: string }) {
  return (
    <div className="card-surface p-4 sm:p-5">
      <Icon className={`h-5 w-5 ${cls}`} />
      <p className="mt-3 font-display text-3xl font-bold">{value}</p>
      <p className="text-xs text-muted-foreground sm:text-sm">{label}</p>
    </div>
  );
}
