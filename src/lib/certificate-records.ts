import type { AuditEntry, Certificate } from "@/mocks/data";

let fallbackIdCounter = 0;

export function createRecordId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }

  fallbackIdCounter += 1;
  return `${Date.now()}-${fallbackIdCounter}-${Math.random().toString(36).slice(2)}`;
}

export function deduplicateCertificateRecords(records: Certificate[]): Certificate[] {
  const ordered = records
    .map((record, index) => ({ record, index, timestamp: Date.parse(record.createdAt) }))
    .sort((a, b) => {
      if (Number.isFinite(a.timestamp) && Number.isFinite(b.timestamp)) {
        return a.timestamp - b.timestamp || a.index - b.index;
      }
      return a.index - b.index;
    });
  const retained: typeof ordered = [];

  for (const candidate of ordered) {
    if (candidate.record.source === "demo") {
      retained.push(candidate);
      continue;
    }

    const signature = candidate.record.onChain.txSignature.trim();
    const duplicate = retained.some(({ record }) => {
      if (record.source === "demo") return false;
      const previousSignature = record.onChain.txSignature.trim();
      const sameSignature = signature !== "" && signature === previousSignature;
      const conflictingSignatures =
        signature !== "" && previousSignature !== "" && signature !== previousSignature;
      return sameSignature || (record.id === candidate.record.id && !conflictingSignatures);
    });

    if (!duplicate) retained.push(candidate);
  }

  return retained.sort((a, b) => a.index - b.index).map(({ record }) => record);
}

export function deduplicateAuditEntries(entries: AuditEntry[]): AuditEntry[] {
  const ordered = entries
    .map((entry, index) => ({ entry, index, timestamp: Date.parse(entry.at) }))
    .sort((a, b) => {
      if (Number.isFinite(a.timestamp) && Number.isFinite(b.timestamp)) {
        return a.timestamp - b.timestamp || a.index - b.index;
      }
      return a.index - b.index;
    });
  const seenIds = new Set<string>();
  const retained = ordered.filter(({ entry }) => {
    if (seenIds.has(entry.id)) return false;
    seenIds.add(entry.id);
    return true;
  });
  return retained.sort((a, b) => a.index - b.index).map(({ entry }) => entry);
}

export function areDuplicateAdjacentHistoryEntries(
  previous: AuditEntry,
  current: AuditEntry,
): boolean {
  const previousTime = Date.parse(previous.at);
  const currentTime = Date.parse(current.at);
  const sameMinute =
    Number.isFinite(previousTime) &&
    Number.isFinite(currentTime) &&
    Math.floor(previousTime / 60_000) === Math.floor(currentTime / 60_000);
  return (
    sameMinute &&
    previous.action === current.action &&
    previous.code === current.code &&
    previous.actor === current.actor &&
    previous.note === current.note
  );
}
