import { Link } from "@tanstack/react-router";
import { Logo } from "./Logo";
import { Button } from "@/components/ui/button";
import { useStore, shortKey } from "@/lib/store";

export function PublicHeader() {
  const { wallet } = useStore();
  const home = wallet?.role === "admin" ? "/admin" : wallet?.role === "student" ? "/student" : null;
  return (
    <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <Logo />
        <nav className="flex items-center gap-2">
          <Link to="/verify" className="hidden rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground sm:block" activeProps={{ className: "text-foreground" }}>
            Verifikasi
          </Link>
          {home ? (
            <Button asChild size="sm"><Link to={home}>Dashboard · <span className="font-mono">{shortKey(wallet!.publicKey)}</span></Link></Button>
          ) : (
            <Button asChild size="sm"><Link to="/connect">Connect Wallet</Link></Button>
          )}
        </nav>
      </div>
    </header>
  );
}
