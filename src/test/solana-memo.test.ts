import { describe, expect, it } from "vitest";
import { PHANTOM_ADMIN_WALLET } from "@/mocks/data";
import { parseMemoTransaction } from "@/lib/solana-memo";

const memoProgramId = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
const memoV1ProgramId = "Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo";
const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function encodeBase58(bytes: Uint8Array): string {
  let value = 0n;
  for (const byte of bytes) value = value * 256n + BigInt(byte);
  let encoded = "";
  while (value > 0n) {
    encoded = alphabet[Number(value % 58n)] + encoded;
    value /= 58n;
  }
  const zeroPrefix = bytes.findIndex((byte) => byte !== 0);
  return `${"1".repeat(zeroPrefix < 0 ? bytes.length : zeroPrefix)}${encoded}`;
}

describe("Solana Memo transaction parsing", () => {
  it("finds a base58 Memo among additional transaction instructions", () => {
    const memo =
      "certichain:v1|CC-2026-8BHN|5ea40ba941e9ff8e478ee424c664f9d289ac370e26b9356652b5ff4cffae7254";
    const result = parseMemoTransaction({
      transaction: {
        message: {
          header: { numRequiredSignatures: 1 },
          accountKeys: [
            PHANTOM_ADMIN_WALLET,
            "ComputeBudget111111111111111111111111111111",
            memoProgramId,
          ],
          instructions: [
            { programIdIndex: 1, data: "3qi1MbrtkR83" },
            { programIdIndex: 1, data: "Fj2Eoy" },
            {
              programIdIndex: 2,
              accounts: [0],
              data: encodeBase58(new TextEncoder().encode(memo)),
            },
          ],
        },
      },
      slot: 1,
      meta: { err: null },
    });

    expect(result).toEqual({
      kind: "memo",
      feePayer: PHANTOM_ADMIN_WALLET,
      memo,
    });
  });

  it("accepts parsed Memo1 instructions and trims their text", () => {
    const memo = "certichain:v1|CC-TEST|hash";
    const result = parseMemoTransaction({
      transaction: {
        message: {
          header: { numRequiredSignatures: 1 },
          accountKeys: [PHANTOM_ADMIN_WALLET],
          instructions: [{ programId: memoV1ProgramId, parsed: ` ${memo} ` }],
        },
      },
      slot: 1,
      meta: { err: null },
    });

    expect(result).toEqual({
      kind: "memo",
      feePayer: PHANTOM_ADMIN_WALLET,
      memo,
    });
  });

  it("rejects transactions whose meta.err is not null", () => {
    const result = parseMemoTransaction({
      transaction: {
        message: {
          header: { numRequiredSignatures: 1 },
          accountKeys: [PHANTOM_ADMIN_WALLET, memoProgramId],
          instructions: [{ programIdIndex: 1, parsed: "memo" }],
        },
      },
      slot: 1,
      meta: { err: "failed" },
    });

    expect(result.kind).toBe("transaction-failed");
  });
});
