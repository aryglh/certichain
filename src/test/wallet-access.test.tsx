import { fireEvent, render, screen } from "@testing-library/react";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { beforeEach, describe, expect, it } from "vitest";
import { useStore, StoreProvider } from "@/lib/store";
import { PHANTOM_ADMIN_WALLET } from "@/mocks/data";

function WalletAccessProbe() {
  const { connectExternal, wallet } = useStore();

  return (
    <>
      <button onClick={() => connectExternal(PHANTOM_ADMIN_WALLET)}>Connect registered</button>
      <button onClick={() => connectExternal(PHANTOM_ADMIN_WALLET.toLowerCase())}>
        Connect case changed
      </button>
      <output>{wallet?.role ?? "disconnected"}</output>
    </>
  );
}

describe("external wallet access", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("resolves the full registered address as admin and matches case-sensitively", async () => {
    render(
      <ConnectionProvider endpoint="http://127.0.0.1:8899">
        <WalletProvider wallets={[]} autoConnect={false}>
          <StoreProvider>
            <WalletAccessProbe />
          </StoreProvider>
        </WalletProvider>
      </ConnectionProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Connect registered" }));
    expect(await screen.findByText("admin")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Connect case changed" }));
    expect(await screen.findByText("public")).toBeInTheDocument();
  });
});
