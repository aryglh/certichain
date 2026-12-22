import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import {
  Connection,
  clusterApiUrl,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  DEMO_WALLETS,
  SEED_VERIFY_COUNT,
  dummyHash,
  makeCode,
  seedAudit,
  seedCertificates,
  type AuditAction,
  type AuditEntry,
  type Certificate,
  type CertStatus,
  type DemoWallet,
} from "@/mocks/data";
import { certificateInputSchema, type CertificateInput } from "@/lib/validation";
import { prepareCertificateFile } from "@/lib/certificate-file";
import { getCertificateFile, saveCertificateFile } from "@/lib/certificate-file-storage";
import { serializeCanonicalCertificateData, sha256Hex } from "@/lib/certificate-hash";
import {
  createRecordId,
  deduplicateAuditEntries,
  deduplicateCertificateRecords,
} from "@/lib/certificate-records";
import { MEMO_PROGRAM_ID, parseMemoTransaction } from "@/lib/solana-memo";

const KEY = "certichain-state-v1";

interface State {
  certificates: Certificate[];
  audit: AuditEntry[];
  verifyCount: number;
  wallet: DemoWallet | null;
}

export type VerifyResult =
  | {
      kind: "recorded";
      certificate: Certificate | null;
      hash: string;
      code: string;
      pencatat: string;
      waktu: string;
      signature: string;
      slot: number;
      reasonCode: VerifyReasonCode;
      reason: string;
      expectedMemo: string;
      memoRead: string;
    }
  | { kind: "demo"; certificate: Certificate }
  | {
      kind: "not-recorded";
      hash: string | null;
      reasonCode: VerifyReasonCode;
      reason: string;
      expectedMemo: string | null;
      memoRead: string | null;
    }
  | {
      kind: "mismatch";
      certificate: Certificate | null;
      hash: string;
      message: string;
      reasonCode: VerifyReasonCode;
      reason: string;
      expectedMemo: string;
      memoRead: string | null;
    };

export type VerifyReasonCode =
  | "verified"
  | "transaction-not-found"
  | "rpc-busy"
  | "memo-not-found"
  | "memo-code-mismatch"
  | "file-hash-mismatch"
  | "unregistered-admin"
  | "transaction-failed"
  | "memo-mismatch"
  | "file-unavailable"
  | "wrong-network"
  | "rpc-error";

export type IssueProgress = "preparing" | "waiting-for-approval" | "confirming" | "success";

export interface IssuedCertificate {
  certificate: Certificate;
}

interface Ctx extends State {
  ready: boolean;
  connect: (w: DemoWallet) => Promise<void>;
  connectExternal: (publicKey: string) => DemoWallet;
  disconnect: () => void;
  issueCertificate: (
    input: CertificateInput,
    file: File,
    onProgress?: (progress: IssueProgress) => void,
  ) => Promise<IssuedCertificate>;
  updateCertificate: (id: string, input: CertificateInput) => Certificate;
  setStatus: (id: string, status: CertStatus) => void;
  verify: (query: string) => Promise<VerifyResult>;
}

const StoreCtx = createContext<Ctx | null>(null);

function initial(): State {
  const certificates = seedCertificates();
  return {
    certificates,
    audit: seedAudit(certificates),
    verifyCount: SEED_VERIFY_COUNT,
    wallet: null,
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const REGISTERED_ADMIN_ADDRESSES = DEMO_WALLETS.filter((wallet) => wallet.role === "admin").map(
  (wallet) => wallet.publicKey,
);

const VERIFY_REASON_MESSAGES: Record<VerifyReasonCode, string> = {
  verified: "Memo cocok dengan catatan di blockchain",
  "transaction-not-found": "Transaksi belum ditemukan",
  "rpc-busy": "RPC sedang sibuk, coba lagi",
  "memo-not-found": "Memo tidak ditemukan",
  "memo-code-mismatch": "Kode pada memo berbeda",
  "file-hash-mismatch": "Hash pada memo berbeda dari file",
  "unregistered-admin": "Penandatangan bukan admin terdaftar",
  "transaction-failed": "Transaksi devnet gagal",
  "memo-mismatch": "Memo berbeda dari catatan lokal",
  "file-unavailable": "File tidak tersedia di browser ini",
  "wrong-network": "RPC aktif bukan Solana Devnet",
  "rpc-error": "Gagal memverifikasi transaksi di devnet",
};

function reasonMessage(reasonCode: VerifyReasonCode): string {
  return VERIFY_REASON_MESSAGES[reasonCode];
}

class RpcBusyError extends Error {
  constructor() {
    super("RPC sedang sibuk, coba lagi");
    this.name = "RpcBusyError";
  }
}

function isRetryableRpcError(error: unknown): boolean {
  let current = error;
  for (let depth = 0; depth < 4; depth += 1) {
    if (typeof current !== "object" || current === null) {
      if (typeof current === "string" && /429|network|fetch failed|timeout/i.test(current)) {
        return true;
      }
      return false;
    }

    const record = current as Record<string, unknown>;
    const status = record["status"] ?? record["statusCode"] ?? record["code"];
    if (status === 429 || status === "429" || status === 502 || status === 503 || status === 504) {
      return true;
    }
    const message = "message" in current ? String(current.message) : "";
    if (
      /429|502|503|504|too many requests|network|fetch failed|failed to fetch|load failed|timeout|timed out|econnreset|econnrefused|econnaborted|etimedout|enotfound|eai_again|err_network|socket|connection (?:reset|refused|failed|closed)/i.test(
        message,
      )
    ) {
      return true;
    }
    current = record["cause"];
  }
  return false;
}

async function retryRpc<T>(operation: () => Promise<T>): Promise<T> {
  for (let retry = 0; retry <= 3; retry += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isRetryableRpcError(error)) throw error;
      if (retry === 3) throw new RpcBusyError();
      await sleep(1500);
    }
  }
  throw new RpcBusyError();
}

function isPhantomUserRejection(error: unknown): boolean {
  let current = error;
  for (let depth = 0; depth < 3; depth += 1) {
    if (typeof current !== "object" || current === null) {
      return false;
    }
    if ("code" in current && current.code === 4001) {
      return true;
    }
    current = "cause" in current ? current.cause : null;
  }
  return false;
}

async function assertDevnetConnection(connection: Connection): Promise<void> {
  const [activeGenesisHash, devnetGenesisHash] = await Promise.all([
    connection.getGenesisHash(),
    new Connection(clusterApiUrl("devnet"), "confirmed").getGenesisHash(),
  ]);
  if (activeGenesisHash !== devnetGenesisHash) {
    throw new Error(
      "Jaringan wallet atau RPC tidak terdeteksi sebagai Solana devnet. Pindahkan Phantom ke Devnet lalu coba lagi.",
    );
  }
}

async function scanRecentAdminMemos(connection: Connection, hash: string): Promise<VerifyResult> {
  try {
    await retryRpc(() => assertDevnetConnection(connection));
    for (const issuerAddress of REGISTERED_ADMIN_ADDRESSES) {
      const signatures = await retryRpc(() =>
        connection.getSignaturesForAddress(
          new PublicKey(issuerAddress),
          { limit: 100 },
          "confirmed",
        ),
      );
      for (const confirmedSignature of signatures) {
        if (confirmedSignature.err) continue;

        const transaction = await retryRpc(() =>
          connection.getTransaction(confirmedSignature.signature, {
            commitment: "confirmed",
            maxSupportedTransactionVersion: 0,
          }),
        );
        if (!transaction) continue;

        const parsed = parseMemoTransaction(transaction);
        if (
          parsed.kind !== "memo" ||
          !parsed.feePayer ||
          !REGISTERED_ADMIN_ADDRESSES.includes(parsed.feePayer)
        ) {
          continue;
        }

        const memoParts = parsed.memo.match(/^certichain:v1\|([^|]+)\|([\da-f]{64})$/i);
        const memoCode = memoParts?.[1];
        const memoHash = memoParts?.[2]?.toLowerCase();
        if (!memoCode || memoHash !== hash) continue;

        return {
          kind: "recorded",
          certificate: null,
          hash,
          code: memoCode,
          pencatat: parsed.feePayer,
          waktu:
            transaction.blockTime == null
              ? ""
              : new Date(transaction.blockTime * 1000).toISOString(),
          signature: confirmedSignature.signature,
          slot: transaction.slot,
          reasonCode: "verified",
          reason: reasonMessage("verified"),
          expectedMemo: parsed.memo,
          memoRead: parsed.memo,
        };
      }
    }
    return {
      kind: "not-recorded",
      hash,
      reasonCode: "memo-not-found",
      reason: reasonMessage("memo-not-found"),
      expectedMemo: null,
      memoRead: null,
    };
  } catch (error) {
    if (error instanceof RpcBusyError) {
      return {
        kind: "not-recorded",
        hash,
        reasonCode: "rpc-busy",
        reason: reasonMessage("rpc-busy"),
        expectedMemo: null,
        memoRead: null,
      };
    }
    if (error instanceof Error && error.message.includes("Solana devnet")) {
      return {
        kind: "not-recorded",
        hash,
        reasonCode: "wrong-network",
        reason: reasonMessage("wrong-network"),
        expectedMemo: null,
        memoRead: null,
      };
    }
    return {
      kind: "not-recorded",
      hash,
      reasonCode: "rpc-error",
      reason: reasonMessage("rpc-error"),
      expectedMemo: null,
      memoRead: null,
    };
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(initial);
  const [ready, setReady] = useState(false);
  const persistenceFailureShown = useRef(false);
  const { connection } = useConnection();
  const {
    publicKey: adapterPublicKey,
    connected,
    wallet: adapterWallet,
    sendTransaction,
  } = useWallet();

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as State;
        // Re-validate demo roles and keep unknown wallets public-only.
        const wallet = parsed.wallet
          ? (DEMO_WALLETS.find((w) => w.publicKey === parsed.wallet?.publicKey) ??
            (parsed.wallet.role === "public" && typeof parsed.wallet.publicKey === "string"
              ? {
                  publicKey: parsed.wallet.publicKey,
                  label: "Phantom Wallet",
                  role: "public" as const,
                }
              : null))
          : null;
        const certificates = deduplicateCertificateRecords(
          parsed.certificates.map((certificate) => ({
            ...certificate,
            source: certificate.source === "devnet" ? "devnet" : "demo",
          })),
        );
        setState({
          ...parsed,
          certificates,
          audit: deduplicateAuditEntries(parsed.audit),
          wallet,
        });
      }
    } catch {
      toast.error("Data sertifikat lokal tidak dapat dibaca di browser ini.");
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      persistenceFailureShown.current = false;
    } catch {
      if (!persistenceFailureShown.current) {
        toast.error("Penyimpanan metadata lokal browser penuh atau tidak tersedia.");
        persistenceFailureShown.current = true;
      }
    }
  }, [state, ready]);

  const log = (
    s: State,
    action: AuditAction,
    code: string,
    note: string,
    actor?: string,
  ): AuditEntry[] => [
    {
      id: createRecordId(),
      action,
      code,
      actor: actor ?? s.wallet?.publicKey ?? "publik",
      at: new Date().toISOString(),
      note,
    },
    ...s.audit,
  ];

  const requireAdmin = (s: State) => {
    if (s.wallet?.role !== "admin") throw new Error("Akses ditolak: hanya admin.");
  };

  const connect = useCallback(async (w: DemoWallet) => {
    await sleep(900);
    const known = DEMO_WALLETS.find((d) => d.publicKey === w.publicKey);
    if (!known) throw new Error("Wallet tidak dikenal");
    setState((s) => ({ ...s, wallet: known }));
  }, []);

  const connectExternal = useCallback((publicKey: string): DemoWallet => {
    const key = publicKey.trim();
    if (!key) throw new Error("Phantom tidak mengembalikan public key.");
    const wallet = DEMO_WALLETS.find((demoWallet) => demoWallet.publicKey === key) ?? {
      publicKey: key,
      label: "Phantom Wallet",
      role: "public" as const,
    };
    setState((s) => ({ ...s, wallet }));
    return wallet;
  }, []);

  const disconnect = useCallback(() => setState((s) => ({ ...s, wallet: null })), []);

  const issueCertificate = useCallback(
    async (
      input: CertificateInput,
      file: File,
      onProgress?: (progress: IssueProgress) => void,
    ): Promise<IssuedCertificate> => {
      onProgress?.("preparing");
      requireAdmin(state);
      const data = certificateInputSchema.parse(input);
      if (!connected || !adapterPublicKey || adapterWallet?.adapter.name !== "Phantom") {
        throw new Error("Hubungkan wallet Phantom sebelum menerbitkan sertifikat.");
      }

      const signerAddress = adapterPublicKey.toBase58();
      const registeredAdmin = DEMO_WALLETS.find(
        (knownWallet) => knownWallet.publicKey === signerAddress && knownWallet.role === "admin",
      );
      if (
        !registeredAdmin ||
        state.wallet?.publicKey !== signerAddress ||
        state.wallet.role !== "admin"
      ) {
        throw new Error("Hanya wallet Phantom Admin terdaftar yang dapat mencatat sertifikat.");
      }

      await assertDevnetConnection(connection);

      const preparedFile = await prepareCertificateFile(file);
      const existingFile = state.certificates.find(
        (certificate) => certificate.fileHash === preparedFile.hash,
      );
      if (existingFile) {
        throw new Error(`File ini sudah pernah diterbitkan dengan kode ${existingFile.code}`);
      }

      let codeSeed = state.certificates.length + 1 + (Date.now() % 997);
      let code = makeCode(codeSeed);
      while (state.certificates.some((certificate) => certificate.code === code)) {
        codeSeed += 1;
        code = makeCode(codeSeed);
      }
      const certificateData: CertificateInput = {
        ...data,
        description: data.description ?? "",
      };
      const hash = preparedFile.hash;
      await saveCertificateFile({
        hash,
        blob: preparedFile.file,
        name: preparedFile.name,
        type: preparedFile.type,
        size: preparedFile.size,
      });
      const memo = `certichain:v1|${code}|${hash}`;
      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
      const transaction = new Transaction({
        feePayer: adapterPublicKey,
        recentBlockhash: blockhash,
      }).add(
        new TransactionInstruction({
          keys: [
            {
              pubkey: adapterPublicKey,
              isSigner: true,
              isWritable: false,
            },
          ],
          programId: MEMO_PROGRAM_ID,
          data: new TextEncoder().encode(memo) as TransactionInstruction["data"],
        }),
      );

      onProgress?.("waiting-for-approval");
      let txSignature: string;
      try {
        txSignature = await sendTransaction(transaction, connection);
      } catch (error) {
        if (isPhantomUserRejection(error)) {
          throw new Error("Persetujuan transaksi di Phantom dibatalkan.");
        }
        throw error;
      }

      onProgress?.("confirming");
      const confirmation = await connection.confirmTransaction(
        { signature: txSignature, blockhash, lastValidBlockHeight },
        "confirmed",
      );
      if (confirmation.value.err) {
        throw new Error("Transaksi Memo gagal dikonfirmasi di devnet.");
      }

      const timestamp = new Date().toISOString();
      const cert: Certificate = {
        id: createRecordId(),
        code,
        memo,
        fileHash: hash,
        fileName: preparedFile.name,
        fileType: preparedFile.type,
        fileSize: preparedFile.size,
        onchain: false,
        source: "devnet",
        onChain: {
          hash,
          status: "valid",
          timestamp,
          issuer: signerAddress,
          txSignature,
          slot: confirmation.context.slot,
        },
        offChain: certificateData,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      setState((s) => {
        if (
          s.certificates.some(
            (existing) =>
              existing.onChain.txSignature === txSignature || existing.fileHash === hash,
          )
        ) {
          return s;
        }
        return {
          ...s,
          certificates: [cert, ...s.certificates],
          audit: log(s, "issue", code, `Diterbitkan untuk ${data.nim}`, signerAddress),
        };
      });
      onProgress?.("success");
      return { certificate: cert };
    },
    [adapterPublicKey, adapterWallet, connected, connection, sendTransaction, state],
  );

  const updateCertificate = useCallback(
    (id: string, input: CertificateInput) => {
      requireAdmin(state);
      const data = certificateInputSchema.parse(input);
      const existing = state.certificates.find((c) => c.id === id);
      if (!existing) throw new Error("Sertifikat tidak ditemukan");
      if (existing.source !== "demo") {
        throw new Error("Sertifikat tercatat di devnet dan tidak dapat diubah.");
      }
      const now = new Date().toISOString();
      const updated: Certificate = {
        ...existing,
        offChain: { ...data, description: data.description || existing.offChain.description },
        onChain: {
          ...existing.onChain,
          hash: dummyHash(`${existing.code}|${data.nim}|${data.activity}|${data.eventDate}`),
          timestamp: now,
        },
        updatedAt: now,
      };
      setState((s) => ({
        ...s,
        certificates: s.certificates.map((c) => (c.id === id ? updated : c)),
        audit: log(s, "update", existing.code, "Data diperbarui, hash baru dicatat"),
      }));
      return updated;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state],
  );

  const setStatus = useCallback(
    (id: string, status: CertStatus) => {
      requireAdmin(state);
      const certificate = state.certificates.find((item) => item.id === id);
      if (!certificate) throw new Error("Sertifikat tidak ditemukan");
      if (certificate.source !== "demo") {
        throw new Error("Status sertifikat devnet tidak dapat diubah tanpa instruksi on-chain.");
      }
      setState((s) => {
        const c = s.certificates.find((x) => x.id === id);
        if (!c) return s;
        const now = new Date().toISOString();
        return {
          ...s,
          certificates: s.certificates.map((x) =>
            x.id === id
              ? { ...x, onChain: { ...x.onChain, status, timestamp: now }, updatedAt: now }
              : x,
          ),
          audit: log(
            s,
            status === "revoked" ? "revoke" : "restore",
            c.code,
            status === "revoked"
              ? "Status diubah menjadi Dicabut"
              : "Status dipulihkan menjadi Valid",
          ),
        };
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state],
  );

  const verify = useCallback(
    async (query: string): Promise<VerifyResult> => {
      const normalizedQuery = query.trim();
      const q = normalizedQuery.toLowerCase();
      const requestedHash = /^[\da-f]{64}$/i.test(normalizedQuery) ? q : null;
      const certificate =
        state.certificates.find((candidate) => candidate.code.toLowerCase() === q) ??
        state.certificates.find(
          (candidate) =>
            candidate.onChain.hash.toLowerCase() === q || candidate.fileHash?.toLowerCase() === q,
        );
      let result: VerifyResult = {
        kind: "not-recorded",
        hash: requestedHash,
        reasonCode: "transaction-not-found",
        reason: reasonMessage("transaction-not-found"),
        expectedMemo: null,
        memoRead: null,
      };

      if (certificate?.source === "demo") {
        result = { kind: "demo", certificate };
      } else if (certificate) {
        let expectedHash = certificate.fileHash ?? certificate.onChain.hash;
        let expectedMemo = certificate.memo ?? `certichain:v1|${certificate.code}|${expectedHash}`;
        let currentFileHash: string | null = null;
        let legacyRecordHashValid = true;

        if (certificate.fileHash) {
          try {
            const storedFile = await getCertificateFile(certificate.fileHash);
            if (storedFile) {
              currentFileHash = await sha256Hex(await storedFile.blob.arrayBuffer());
            }
          } catch {
            result = {
              kind: "mismatch",
              certificate,
              hash: certificate.fileHash,
              message: reasonMessage("file-unavailable"),
              reasonCode: "file-unavailable",
              reason: reasonMessage("file-unavailable"),
              expectedMemo,
              memoRead: null,
            };
          }
        } else if (!certificate.memo && certificate.salt) {
          const input: CertificateInput = {
            nim: certificate.offChain.nim,
            studentName: certificate.offChain.studentName,
            activity: certificate.offChain.activity,
            organizer: certificate.offChain.organizer,
            role: certificate.offChain.role,
            eventDate: certificate.offChain.eventDate,
            description: certificate.offChain.description,
          };
          const recomputedHash = await sha256Hex(
            new TextEncoder().encode(
              serializeCanonicalCertificateData(certificate.code, certificate.salt, input),
            ),
          );
          legacyRecordHashValid =
            recomputedHash === certificate.onChain.hash &&
            (requestedHash === null || requestedHash === recomputedHash);
          expectedHash = recomputedHash;
          expectedMemo = `certichain:v1|${certificate.code}|${recomputedHash}`;
        }

        if (requestedHash && certificate.fileHash && requestedHash !== certificate.fileHash) {
          result = {
            kind: "mismatch",
            certificate,
            hash: expectedHash,
            message: reasonMessage("file-hash-mismatch"),
            reasonCode: "file-hash-mismatch",
            reason: reasonMessage("file-hash-mismatch"),
            expectedMemo,
            memoRead: null,
          };
        } else if (!certificate.fileHash && !legacyRecordHashValid) {
          result = {
            kind: "mismatch",
            certificate,
            hash: expectedHash,
            message: reasonMessage("memo-mismatch"),
            reasonCode: "memo-mismatch",
            reason: reasonMessage("memo-mismatch"),
            expectedMemo,
            memoRead: null,
          };
        } else if (result.kind !== "mismatch" || result.reasonCode !== "file-unavailable") {
          try {
            await retryRpc(() => assertDevnetConnection(connection));
            const transaction = await retryRpc(() =>
              connection.getTransaction(certificate.onChain.txSignature, {
                commitment: "confirmed",
                maxSupportedTransactionVersion: 0,
              }),
            );

            if (!transaction) {
              result = {
                kind: "not-recorded",
                hash: expectedHash,
                reasonCode: "transaction-not-found",
                reason: reasonMessage("transaction-not-found"),
                expectedMemo,
                memoRead: null,
              };
            } else {
              const parsed = parseMemoTransaction(transaction);
              if (parsed.kind === "transaction-failed") {
                result = {
                  kind: "mismatch",
                  certificate,
                  hash: expectedHash,
                  message: reasonMessage("transaction-failed"),
                  reasonCode: "transaction-failed",
                  reason: reasonMessage("transaction-failed"),
                  expectedMemo,
                  memoRead: null,
                };
              } else if (parsed.kind === "memo-not-found") {
                result = {
                  kind: "mismatch",
                  certificate,
                  hash: expectedHash,
                  message: reasonMessage("memo-not-found"),
                  reasonCode: "memo-not-found",
                  reason: reasonMessage("memo-not-found"),
                  expectedMemo,
                  memoRead: null,
                };
              } else if (
                !parsed.feePayer ||
                !REGISTERED_ADMIN_ADDRESSES.includes(parsed.feePayer)
              ) {
                result = {
                  kind: "mismatch",
                  certificate,
                  hash: expectedHash,
                  message: reasonMessage("unregistered-admin"),
                  reasonCode: "unregistered-admin",
                  reason: reasonMessage("unregistered-admin"),
                  expectedMemo,
                  memoRead: parsed.memo,
                };
              } else {
                const expectedParts = expectedMemo.match(
                  /^certichain:v1\|([^|]+)\|([\da-f]{64})$/i,
                );
                const memoParts = parsed.memo.match(/^certichain:v1\|([^|]+)\|([\da-f]{64})$/i);
                if (!memoParts) {
                  result = {
                    kind: "mismatch",
                    certificate,
                    hash: expectedHash,
                    message: reasonMessage("memo-mismatch"),
                    reasonCode: "memo-mismatch",
                    reason: reasonMessage("memo-mismatch"),
                    expectedMemo,
                    memoRead: parsed.memo,
                  };
                } else if (memoParts[1] !== certificate.code) {
                  result = {
                    kind: "mismatch",
                    certificate,
                    hash: expectedHash,
                    message: reasonMessage("memo-code-mismatch"),
                    reasonCode: "memo-code-mismatch",
                    reason: reasonMessage("memo-code-mismatch"),
                    expectedMemo,
                    memoRead: parsed.memo,
                  };
                } else if (
                  certificate.fileHash &&
                  ((currentFileHash !== null && currentFileHash !== certificate.fileHash) ||
                    memoParts?.[2]?.toLowerCase() !==
                      (currentFileHash ?? certificate.fileHash).toLowerCase() ||
                    memoParts?.[2]?.toLowerCase() !== expectedParts?.[2]?.toLowerCase())
                ) {
                  result = {
                    kind: "mismatch",
                    certificate,
                    hash: expectedHash,
                    message: reasonMessage("file-hash-mismatch"),
                    reasonCode: "file-hash-mismatch",
                    reason: reasonMessage("file-hash-mismatch"),
                    expectedMemo,
                    memoRead: parsed.memo,
                  };
                } else if (parsed.memo !== expectedMemo) {
                  result = {
                    kind: "mismatch",
                    certificate,
                    hash: expectedHash,
                    message: reasonMessage("memo-mismatch"),
                    reasonCode: "memo-mismatch",
                    reason: reasonMessage("memo-mismatch"),
                    expectedMemo,
                    memoRead: parsed.memo,
                  };
                } else {
                  const waktu =
                    transaction.blockTime == null
                      ? ""
                      : new Date(transaction.blockTime * 1000).toISOString();
                  result = {
                    kind: "recorded",
                    certificate,
                    hash: expectedHash,
                    code: certificate.code,
                    pencatat: parsed.feePayer,
                    waktu,
                    signature: certificate.onChain.txSignature,
                    slot: transaction.slot,
                    reasonCode: "verified",
                    reason: reasonMessage("verified"),
                    expectedMemo,
                    memoRead: parsed.memo,
                  };
                }
              }
            }
          } catch (error) {
            const reasonCode: VerifyReasonCode =
              error instanceof RpcBusyError
                ? "rpc-busy"
                : error instanceof Error && error.message.includes("Solana devnet")
                  ? "wrong-network"
                  : "rpc-error";
            result = {
              kind: "not-recorded",
              hash: expectedHash,
              reasonCode,
              reason: reasonMessage(reasonCode),
              expectedMemo,
              memoRead: null,
            };
          }
        }
      } else if (requestedHash) {
        result = await scanRecentAdminMemos(connection, requestedHash);
      }

      setState((currentState) => {
        let certificates = currentState.certificates;
        let audit = currentState.audit;
        if (
          certificate?.source === "devnet" &&
          result.kind !== "demo" &&
          result.reasonCode !== "rpc-busy" &&
          result.reasonCode !== "wrong-network" &&
          result.reasonCode !== "rpc-error" &&
          result.reasonCode !== "file-unavailable"
        ) {
          const currentCertificate = currentState.certificates.find(
            (item) => item.id === certificate.id,
          );
          if (currentCertificate) {
            const isOnchain = result.kind === "recorded";
            const statusChanged = currentCertificate.onchain !== isOnchain;
            const updatedAt = new Date().toISOString();
            const updatedCertificate: Certificate = {
              ...currentCertificate,
              onchain: isOnchain,
              ...(result.kind === "recorded"
                ? {
                    memo: currentCertificate.memo ?? result.expectedMemo,
                    onChain: {
                      ...currentCertificate.onChain,
                      hash: result.hash,
                      issuer: result.pencatat,
                      timestamp: result.waktu || currentCertificate.onChain.timestamp,
                      slot: result.slot,
                    },
                  }
                : {}),
              ...(statusChanged ? { updatedAt } : {}),
            };
            certificates = currentState.certificates.map((item) =>
              item.id === currentCertificate.id ? updatedCertificate : item,
            );
            if (statusChanged) {
              audit = log(
                currentState,
                "verify",
                currentCertificate.code,
                isOnchain ? "Bukti hash diverifikasi di Solana devnet" : "Verifikasi devnet gagal",
                "publik",
              );
            }
          }
        }
        return {
          ...currentState,
          certificates,
          audit,
          verifyCount: currentState.verifyCount + 1,
        };
      });
      return result;
    },
    [connection, state],
  );

  const value = useMemo<Ctx>(
    () => ({
      ...state,
      ready,
      connect,
      connectExternal,
      disconnect,
      issueCertificate,
      updateCertificate,
      setStatus,
      verify,
    }),
    [
      state,
      ready,
      connect,
      connectExternal,
      disconnect,
      issueCertificate,
      updateCertificate,
      setStatus,
      verify,
    ],
  );
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}

export const shortKey = (k: string, n = 4) => `${k.slice(0, n)}…${k.slice(-n)}`;
export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
