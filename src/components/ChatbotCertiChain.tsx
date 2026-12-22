import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useStore, type VerifyResult } from "@/lib/store";
import { DEMO_WALLETS, type Certificate } from "@/mocks/data";

type MessageRole = "user" | "assistant";

type ChatMessage = {
  role: MessageRole;
  content: string;
};

const openingMessage =
  "Halo! Saya asisten CertiChain. Tanya cara verifikasi, arti tercatat di blockchain, atau penerbit resmi.";
const invalidResponseMessage = "Server AI belum jalan? Cek terminal npm run server.";
const restrictedDataMessage = "Daftar sertifikat dan NIM hanya tersedia untuk admin.";
const quickQuestions = [
  "Apa arti tercatat di blockchain?",
  "Bagaimana cara verifikasi sertifikat?",
  "Siapa penerbit resmi sertifikat?",
  "Apa yang terjadi kalau file sertifikat diedit?",
  "Bagaimana kalau sertifikat dicabut?",
];

function getStringField(value: unknown, key: string): string | undefined {
  if (typeof value !== "object" || value === null || !(key in value)) {
    return undefined;
  }

  const field = (value as Record<string, unknown>)[key];
  return typeof field === "string" ? field : undefined;
}

function findActiveCertificate(
  certificates: Certificate[],
  message: string,
): Certificate | undefined {
  if (typeof window === "undefined") {
    return undefined;
  }

  const detailId = window.location.pathname.match(/^\/certificates\/([^/]+)$/)?.[1];
  const code = new URLSearchParams(window.location.search).get("code");
  return (
    certificates.find((certificate) => certificate.id === detailId) ??
    certificates.find(
      (certificate) =>
        certificate.code.toLowerCase() === code?.toLowerCase() ||
        certificate.onChain.hash.toLowerCase() === code?.toLowerCase(),
    ) ??
    certificates.find((certificate) =>
      message.toLowerCase().includes(certificate.code.toLowerCase()),
    )
  );
}

function getVerificationFields(certificate: Certificate, result: VerifyResult) {
  const verifiedCertificate =
    result.kind === "demo"
      ? result.certificate
      : result.kind === "recorded"
        ? result.certificate
        : null;

  return {
    status:
      result.kind === "not-recorded" || result.kind === "mismatch"
        ? "belum_tercatat"
        : verifiedCertificate?.onChain.status ?? certificate.onChain.status,
    tercatat_onchain: result.kind === "recorded",
    penerbit: result.kind === "recorded" ? result.pencatat : "",
    waktu_tercatat: result.kind === "recorded" ? result.waktu : "",
    hash: result.kind === "recorded" ? result.hash : certificate.onChain.hash,
  };
}

export function ChatbotCertiChain() {
  const { certificates, verify, wallet, ready } = useStore();
  const { connected, publicKey, wallet: adapterWallet } = useWallet();
  const isAdmin = Boolean(
    ready &&
      connected &&
      publicKey &&
      adapterWallet?.adapter.name === "Phantom" &&
      wallet?.role === "admin" &&
      wallet.publicKey === publicKey.toBase58() &&
      DEMO_WALLETS.some(
        (knownWallet) =>
          knownWallet.publicKey === publicKey.toBase58() &&
          knownWallet.role === "admin",
      ),
  );
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "assistant", content: openingMessage },
  ]);
  const messageListRef = useRef<HTMLDivElement>(null);
  const requestControllerRef = useRef<AbortController | null>(null);
  const previousAdminRef = useRef(isAdmin);

  useEffect(() => {
    if (previousAdminRef.current && !isAdmin) {
      requestControllerRef.current?.abort();
      requestControllerRef.current = null;
      setMessages([{ role: "assistant", content: openingMessage }]);
      setIsLoading(false);
    }
    previousAdminRef.current = isAdmin;
  }, [isAdmin]);

  useEffect(() => {
    if (messageListRef.current) {
      messageListRef.current.scrollTop = messageListRef.current.scrollHeight;
    }
  }, [isLoading, messages]);

  async function sendMessage(pesanOverride?: string) {
    const pesan = pesanOverride?.trim() || input.trim();
    if (!pesan || isLoading) {
      return;
    }

    const asksForNim = /\bnim\b/i.test(pesan);
    const asksForCertificateList =
      /\b(?:daftar|semua|seluruh|all|latest|terbaru)\b/i.test(pesan) &&
      /\b(?:sertifikat|certificate|certificates)\b/i.test(pesan);
    if (!isAdmin && (asksForNim || asksForCertificateList)) {
      setMessages((current) => [
        ...current,
        { role: "user", content: pesan },
        { role: "assistant", content: restrictedDataMessage },
      ]);
      setInput("");
      return;
    }

    const riwayat = messages.slice(-6).map(({ role, content }) => ({ role, content }));
    const controller = new AbortController();
    requestControllerRef.current = controller;
    setMessages((current) => [...current, { role: "user", content: pesan }]);
    setInput("");
    setIsLoading(true);

    try {
      const activeCertificate = findActiveCertificate(certificates, pesan);
      const verificationCache = new Map<string, VerifyResult>();
      const verifyCertificate = async (certificate: Certificate) => {
        const cached = verificationCache.get(certificate.code);
        if (cached) {
          return cached;
        }
        const result = await verify(certificate.code);
        verificationCache.set(certificate.code, result);
        return result;
      };

      const dokumen = activeCertificate
        ? {
            kode: activeCertificate.code,
            judul: activeCertificate.offChain.activity,
            penerima: activeCertificate.offChain.studentName,
            ...(isAdmin ? { nim: activeCertificate.offChain.nim } : {}),
            peran: activeCertificate.offChain.role,
            penyelenggara: activeCertificate.offChain.organizer,
            tanggal: activeCertificate.offChain.eventDate,
            deskripsi: activeCertificate.offChain.description,
            ...getVerificationFields(
              activeCertificate,
              await verifyCertificate(activeCertificate),
            ),
          }
        : undefined;

      const terbaru = isAdmin
        ? await Promise.all(
            [...certificates]
              .sort(
                (left, right) =>
                  new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
              )
              .slice(0, 5)
              .map(async (certificate) => {
                const verified = getVerificationFields(
                  certificate,
                  await verifyCertificate(certificate),
                );
                return {
                  kode: certificate.code,
                  judul: certificate.offChain.activity,
                  penerima: certificate.offChain.studentName,
                  nim: certificate.offChain.nim,
                  peran: certificate.offChain.role,
                  tanggal: certificate.offChain.eventDate,
                  status: verified.status,
                  tercatat_onchain: verified.tercatat_onchain,
                  waktu_terbit: certificate.createdAt,
                };
              }),
          )
        : undefined;

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pesan,
          riwayat,
          ...(dokumen ? { dokumen } : {}),
          ...(isAdmin ? { terbaru } : {}),
        }),
        signal: controller.signal,
      });

      if (requestControllerRef.current !== controller) {
        return;
      }

      let data: unknown;
      try {
        data = await response.json();
      } catch {
        if (requestControllerRef.current !== controller) {
          return;
        }
        setMessages((current) => [
          ...current,
          { role: "assistant", content: invalidResponseMessage },
        ]);
        return;
      }

      if (requestControllerRef.current !== controller) {
        return;
      }

      if (!response.ok) {
        setMessages((current) => [
          ...current,
          {
            role: "assistant",
            content: getStringField(data, "error") ?? "Permintaan gagal. Coba lagi.",
          },
        ]);
        return;
      }

      const answer = getStringField(data, "jawaban");
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: answer ?? "Server AI tidak memberikan jawaban. Coba lagi.",
        },
      ]);
    } catch {
      if (requestControllerRef.current !== controller) {
        return;
      }
      setMessages((current) => [
        ...current,
        { role: "assistant", content: invalidResponseMessage },
      ]);
    } finally {
      if (requestControllerRef.current === controller) {
        requestControllerRef.current = null;
        setIsLoading(false);
      }
    }
  }

  function resetConversation() {
    requestControllerRef.current?.abort();
    requestControllerRef.current = null;
    setMessages([{ role: "assistant", content: openingMessage }]);
    setInput("");
    setIsLoading(false);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  }

  return (
    <div className="fixed bottom-5 right-4 z-50 sm:bottom-6 sm:right-6">
      {isOpen && (
        <section
          aria-label="Asisten CertiChain"
          className="absolute bottom-16 right-0 flex h-[min(560px,70vh)] max-h-[70vh] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xl sm:w-[360px]"
        >
          <header className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="font-semibold">Asisten CertiChain</h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={resetConversation}
                disabled={messages.length === 1 && !isLoading}
                aria-label="Reset percakapan"
                className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="h-5 w-5"
                >
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Tutup chatbot"
                className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="h-5 w-5"
                >
                  <path d="m18 6-12 12M6 6l12 12" />
                </svg>
              </button>
            </div>
          </header>

          <div
            ref={messageListRef}
            aria-live="polite"
            className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4"
          >
            {messages.map((message, index) => (
              <div
                key={`${index}-${message.role}`}
                className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap break-words ${
                  message.role === "user"
                    ? "self-end rounded-br-sm bg-primary text-primary-foreground"
                    : "self-start rounded-bl-sm bg-muted text-foreground"
                }`}
              >
                {message.content}
              </div>
            ))}
            {messages.length === 1 && (
              <div className="flex flex-wrap gap-2">
                {quickQuestions.map((question) => (
                  <button
                    key={question}
                    type="button"
                    onClick={() => void sendMessage(question)}
                    disabled={isLoading}
                    className="rounded-full border border-border bg-background px-3 py-1.5 text-xs text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {question}
                  </button>
                ))}
              </div>
            )}
            {isLoading && (
              <div className="max-w-[85%] self-start rounded-2xl rounded-bl-sm bg-muted px-3 py-2 text-sm text-muted-foreground">
                Mikir dulu...
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="border-t border-border p-3">
            <label htmlFor="certichain-chat-input" className="sr-only">
              Tulis pesan
            </label>
            <textarea
              id="certichain-chat-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={500}
              rows={2}
              placeholder="Tulis pesan..."
              className="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <div className="mt-2 flex justify-end">
              <button
                type="submit"
                disabled={isLoading || input.trim() === ""}
                className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Kirim
              </button>
            </div>
          </form>

          <p className="border-t border-border px-3 py-2 text-center text-xs text-muted-foreground">
            Nama, judul kegiatan, dan (untuk admin) NIM dikirim ke AI untuk menjawab pertanyaan.
            Jangan memakai data asli tanpa persetujuan pemilik.
          </p>
        </section>
      )}

      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-label={isOpen ? "Tutup chatbot" : "Buka chatbot"}
        aria-expanded={isOpen}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-colors hover:bg-primary/90"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="h-6 w-6"
        >
          <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
        </svg>
      </button>
    </div>
  );
}
