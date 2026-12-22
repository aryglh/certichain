import { PublicKey } from "@solana/web3.js";

export const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

const MEMO_PROGRAM_IDS = new Set([
  MEMO_PROGRAM_ID.toBase58(),
  "Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo",
]);

interface MemoInstruction {
  programIdIndex?: number;
  programId?: PublicKey | string;
  accounts?: number[];
  data?: string | Uint8Array;
  parsed?: unknown;
}

interface MemoMessage {
  header?: { numRequiredSignatures: number };
  accountKeys?: (PublicKey | string | { pubkey: string })[];
  staticAccountKeys?: (PublicKey | string | { pubkey: string })[];
  instructions?: MemoInstruction[];
  compiledInstructions?: MemoInstruction[];
}

export interface MemoTransaction {
  transaction: { message: MemoMessage };
  slot: number;
  blockTime?: number | null;
  meta?: { err: unknown | null } | null;
}

export type MemoParseResult =
  | { kind: "transaction-failed"; feePayer: string | null }
  | { kind: "memo-not-found"; feePayer: string | null }
  | { kind: "memo"; feePayer: string | null; memo: string };

function decodeBase58(value: string): Uint8Array {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let decoded = 0n;
  for (const character of value) {
    const digit = alphabet.indexOf(character);
    if (digit < 0) {
      throw new Error("Data instruksi Memo dari devnet tidak valid.");
    }
    decoded = decoded * 58n + BigInt(digit);
  }

  const bytes: number[] = [];
  while (decoded > 0n) {
    bytes.unshift(Number(decoded & 255n));
    decoded >>= 8n;
  }
  let leadingZeroes = 0;
  while (value[leadingZeroes] === "1") {
    leadingZeroes += 1;
  }
  return Uint8Array.from([...Array(leadingZeroes).fill(0), ...bytes]);
}

function publicKeyText(value: PublicKey | string | { pubkey: string } | undefined): string | null {
  if (typeof value === "string") return value;
  if (!value) return null;
  if ("pubkey" in value) return value.pubkey;
  return value.toBase58();
}

function isMemoInstruction(
  instruction: MemoInstruction,
  accountKeys: (PublicKey | string | { pubkey: string })[],
): boolean {
  const programId =
    publicKeyText(instruction.programId) ??
    (instruction.programIdIndex === undefined
      ? null
      : publicKeyText(accountKeys[instruction.programIdIndex]));
  return programId !== null && MEMO_PROGRAM_IDS.has(programId);
}

function getParsedMemo(parsed: unknown): string | null {
  if (typeof parsed === "string") return parsed;
  if (typeof parsed !== "object" || parsed === null) return null;

  if ("memo" in parsed && typeof parsed.memo === "string") return parsed.memo;
  if ("info" in parsed && typeof parsed.info === "string") return parsed.info;
  if (
    "info" in parsed &&
    typeof parsed.info === "object" &&
    parsed.info !== null &&
    "memo" in parsed.info &&
    typeof parsed.info.memo === "string"
  ) {
    return parsed.info.memo;
  }
  return null;
}

export function parseMemoTransaction(transaction: MemoTransaction): MemoParseResult {
  const message = transaction.transaction.message;
  const accountKeys = message.staticAccountKeys ?? message.accountKeys ?? [];
  const firstSigner =
    message.header && message.header.numRequiredSignatures > 0
      ? publicKeyText(accountKeys[0])
      : null;

  if (!transaction.meta || transaction.meta.err !== null) {
    return { kind: "transaction-failed", feePayer: firstSigner };
  }

  const instructions = message.compiledInstructions ?? message.instructions ?? [];
  const memoInstruction = instructions.find((instruction) =>
    isMemoInstruction(instruction, accountKeys),
  );
  if (!memoInstruction) {
    return { kind: "memo-not-found", feePayer: firstSigner };
  }

  try {
    const parsedMemo = getParsedMemo(memoInstruction.parsed);
    const data = memoInstruction.data;
    const memo =
      parsedMemo ??
      (typeof data === "string"
        ? new TextDecoder().decode(decodeBase58(data))
        : data
          ? new TextDecoder().decode(data)
          : null);
    const trimmedMemo = memo?.trim();
    if (!trimmedMemo) return { kind: "memo-not-found", feePayer: firstSigner };
    return { kind: "memo", feePayer: firstSigner, memo: trimmedMemo };
  } catch {
    return { kind: "memo-not-found", feePayer: firstSigner };
  }
}
