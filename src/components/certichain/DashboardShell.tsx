import { useEffect, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { LayoutDashboard, FileBadge, PlusCircle, ShieldCheck, GraduationCap, LogOut, Wallet } from "lucide-react";
import { Logo } from "./Logo";
import { Spinner } from "./States";
import { useStore, shortKey } from "@/lib/store";
import type { Role } from "@/mocks/data";
import { Button } from "@/components/ui/button";

const NAV: Record<"admin" | "student", { to: string; label: string; Icon: typeof LayoutDashboard; exact?: boolean }[]> = {
  admin: [
    { to: "/admin", label: "Dashboard", Icon: LayoutDashboard, exact: true },
    { to: "/admin/certificates", label: "Sertifikat", Icon: FileBadge, exact: true },
    { to: "/admin/certificates/new", label: "Terbitkan", Icon: PlusCircle },
    { to: "/verify", label: "Verifikasi", Icon: ShieldCheck },
  ],
  student: [
    { to: "/student", label: "Sertifikat Saya", Icon: GraduationCap },
    { to: "/verify", label: "Verifikasi", Icon: ShieldCheck },
  ],
};

export function DashboardShell({ role, title, subtitle, actions, children }: { role: Exclude<Role, "public">; title: string; subtitle?: string | undefined; actions?: ReactNode; children: ReactNode }) {
  const { wallet, ready, disconnect } = useStore();
  const navigate = useNavigate();
  const allowed = wallet?.role === role;

  useEffect(() => {
    if (ready && !allowed) navigate({ to: "/connect", search: { denied: wallet ? role : undefined } });
  }, [ready, allowed, wallet, role, navigate]);

  if (!ready || !allowed) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Spinner label="Memeriksa akses wallet…" />
      </div>
    );
  }

  const items = NAV[role];
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col bg-sidebar p-5 text-sidebar-foreground lg:flex">
        <Logo className="text-sidebar-accent-foreground" />
        <nav className="mt-8 flex flex-1 flex-col gap-1">
          {items.map(({ to, label, Icon, exact }) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: !!exact }}
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors hover:bg-sidebar-accent"
              activeProps={{ className: "bg-sidebar-accent text-sidebar-primary" }}
            >
              <Icon className="h-4 w-4" aria-hidden /> {label}
            </Link>
          ))}
        </nav>
        <div className="rounded-lg border border-sidebar-border p-3 text-xs">
          <div className="flex items-center gap-2 text-sidebar-primary">
            <Wallet className="h-3.5 w-3.5" /> {role === "admin" ? "Admin" : "Mahasiswa"} · devnet
          </div>
          <p className="mt-1 font-mono">{shortKey(wallet.publicKey, 6)}</p>
          <button onClick={() => { disconnect(); navigate({ to: "/" }); }} className="mt-3 inline-flex items-center gap-1.5 text-sidebar-foreground/80 hover:text-sidebar-accent-foreground">
            <LogOut className="h-3.5 w-3.5" /> Putuskan wallet
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col pb-20 lg:pb-0">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b bg-background/90 px-4 py-3 backdrop-blur lg:hidden">
          <Logo />
          <Button size="sm" variant="outline" onClick={() => { disconnect(); navigate({ to: "/" }); }}>
            <LogOut className="h-4 w-4" /> <span className="font-mono text-xs">{shortKey(wallet.publicKey)}</span>
          </Button>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
              {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
            </div>
            {actions}
          </div>
          {children}
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-card lg:hidden" aria-label="Navigasi">
        {items.map(({ to, label, Icon, exact }) => (
          <Link key={to} to={to} activeOptions={{ exact: !!exact }} className="flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground" activeProps={{ className: "text-primary" }}>
            <Icon className="h-5 w-5" aria-hidden /> {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
