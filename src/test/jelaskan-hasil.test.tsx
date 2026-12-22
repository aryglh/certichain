import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { JelaskanHasil } from "@/components/JelaskanHasil";

const props = {
  status: "valid" as const,
  kode: "CC-2026-ABCD",
  tercatatOnchain: true,
  penerbit: "Pencatat publik",
  waktu: "2026-11-12T10:00:00.000Z",
  hash: "a".repeat(64),
};

describe("JelaskanHasil", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends only the verification fields and renders the explanation", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ jawaban: "Sertifikat tercatat.\nPeriksa informasi." }),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<JelaskanHasil {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Jelaskan dengan AI" }));

    expect(
      await screen.findByText(
        (_, element) =>
          element?.tagName === "P" &&
          element.textContent?.includes("Sertifikat tercatat.") === true,
      ),
    ).toHaveClass("whitespace-pre-wrap", "break-words");
    expect(fetchMock).toHaveBeenCalledWith("/api/jelaskan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "valid",
        kode: "CC-2026-ABCD",
        tercatat_onchain: true,
        penerbit: "Pencatat publik",
        waktu: "2026-11-12T10:00:00.000Z",
        hash: "a".repeat(64),
      }),
    });
    expect(
      screen.getByText(
        "Penjelasan dibuat AI dan hanya membantu memahami hasil. Keputusan tetap dari sistem dan bagian akademik.",
      ),
    ).toBeInTheDocument();
  });

  it("shows the backend error message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        json: async () => ({ error: "Coba lagi nanti." }),
      }),
    );

    render(<JelaskanHasil {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Jelaskan dengan AI" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Coba lagi nanti.");
  });

  it("shows the server hint for non-JSON responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 502,
        json: async () => {
          throw new SyntaxError("Unexpected token");
        },
      }),
    );

    render(<JelaskanHasil {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Jelaskan dengan AI" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Server AI belum jalan? Cek terminal npm run server.",
    );
  });
});
