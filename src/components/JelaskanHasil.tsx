import { useState } from "react";
import { Button } from "@/components/ui/button";

type Status = "valid" | "belum_tercatat" | "dicabut";

interface JelaskanHasilProps {
  status: Status;
  kode: string;
  tercatatOnchain: boolean;
  penerbit: string;
  waktu: string;
  hash: string;
}

const NON_JSON_ERROR = "Server AI belum jalan? Cek terminal npm run server.";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function JelaskanHasil({
  status,
  kode,
  tercatatOnchain,
  penerbit,
  waktu,
  hash,
}: JelaskanHasilProps) {
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const explain = async () => {
    setLoading(true);
    setAnswer(null);
    setError(null);

    try {
      const response = await fetch("/api/jelaskan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          kode,
          tercatat_onchain: tercatatOnchain,
          penerbit,
          waktu,
          hash,
        }),
      });

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        throw new Error(NON_JSON_ERROR);
      }

      if (!isRecord(payload)) {
        throw new Error(NON_JSON_ERROR);
      }

      if (!response.ok) {
        throw new Error(
          typeof payload["error"] === "string"
            ? payload["error"]
            : `Server AI error (HTTP ${response.status}).`,
        );
      }

      if (typeof payload["jawaban"] !== "string" || !payload["jawaban"].trim()) {
        throw new Error("Server AI tidak mengembalikan penjelasan.");
      }

      setAnswer(payload["jawaban"]);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Gagal menghubungi server AI.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card-surface mt-4 p-5">
      <Button type="button" onClick={() => void explain()} disabled={loading}>
        {loading ? "Mikir dulu..." : "Jelaskan dengan AI"}
      </Button>
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {answer && (
        <div className="mt-4">
          <p className="whitespace-pre-wrap break-words text-sm">{answer}</p>
          <p className="mt-3 text-xs text-gray-500">
            Penjelasan dibuat AI dan hanya membantu memahami hasil. Keputusan tetap dari sistem dan
            bagian akademik.
          </p>
        </div>
      )}
    </div>
  );
}
