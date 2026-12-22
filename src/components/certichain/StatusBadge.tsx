import { CheckCircle2, MinusCircle, XCircle, Link2, Database } from "lucide-react";
import { cn } from "@/lib/utils";

type S = "valid" | "revoked" | "invalid";

const MAP: Record<S, { label: string; cls: string; Icon: typeof CheckCircle2 }> = {
  valid: { label: "Valid", cls: "bg-success-soft text-success border-success/30", Icon: CheckCircle2 },
  revoked: { label: "Dicabut", cls: "bg-revoked-soft text-revoked border-revoked/30", Icon: MinusCircle },
  invalid: { label: "Tidak Valid", cls: "bg-danger-soft text-destructive border-destructive/30", Icon: XCircle },
};

export function StatusBadge({ status, className }: { status: S; className?: string }) {
  const { label, cls, Icon } = MAP[status];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold", cls, className)}>
      <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
    </span>
  );
}

export function DataLayerBadge({ layer }: { layer: "on" | "off" }) {
  return layer === "on" ? (
    <span className="inline-flex items-center gap-1 rounded-md bg-onchain-soft px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-onchain">
      <Link2 className="h-3 w-3" aria-hidden /> On-chain
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-md bg-offchain-soft px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-offchain">
      <Database className="h-3 w-3" aria-hidden /> Off-chain
    </span>
  );
}

export function DemoBadge() {
  return (
    <span className="inline-flex items-center rounded-md border border-muted-foreground/30 bg-muted px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
      DEMO
    </span>
  );
}
