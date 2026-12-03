import type { BatchAuditRecord, CallReceipt } from "@/lib/batch-data";

export type BatchSnapshot = Pick<BatchAuditRecord,
  "id" | "providerId" | "providerName" | "providerSubtitle" | "createdAt" |
  "billedUsdc" | "netPayableUsdc" | "savedUsdc" | "receipts"
>;

const storageKey = "vegent.agent.audit-receipts";
const maxSavedBatches = 12;

export function isRuntimeBatchId(id: string) {
  return /^(?:marketdata|research)-batch-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id);
}

export function snapshotBatch(batch: BatchAuditRecord): BatchSnapshot {
  return {
    id: batch.id,
    providerId: batch.providerId,
    providerName: batch.providerName,
    providerSubtitle: batch.providerSubtitle,
    createdAt: batch.createdAt,
    billedUsdc: batch.billedUsdc,
    netPayableUsdc: batch.netPayableUsdc,
    savedUsdc: batch.savedUsdc,
    receipts: batch.receipts,
  };
}

function isCallReceipt(value: unknown): value is CallReceipt {
  const receipt = value as Partial<CallReceipt> | null;
  return !!receipt &&
    typeof receipt.id === "string" &&
    typeof receipt.requestId === "string" &&
    typeof receipt.tool === "string" &&
    typeof receipt.quotedPrice === "number" && Number.isFinite(receipt.quotedPrice) &&
    (receipt.verdict === "accepted" || receipt.verdict === "rejected") &&
    (receipt.reason === undefined || typeof receipt.reason === "string");
}

export function readBatchSnapshot(value: unknown, batchId: string): BatchSnapshot | undefined {
  const snapshot = value as BatchSnapshot | null;
  if (
    !snapshot || snapshot.id !== batchId ||
    (snapshot.providerId !== "marketdata" && snapshot.providerId !== "web-research") ||
    typeof snapshot.providerName !== "string" ||
    typeof snapshot.providerSubtitle !== "string" ||
    typeof snapshot.createdAt !== "string" ||
    ![snapshot.billedUsdc, snapshot.netPayableUsdc, snapshot.savedUsdc].every(Number.isFinite) ||
    !Array.isArray(snapshot.receipts) || snapshot.receipts.length > 100 ||
    !snapshot.receipts.every(isCallReceipt)
  ) return undefined;

  // Only the receipt data is retained. A browser copy cannot restore proof
  // statuses, authorize payment, or be sent back as an approval.
  return {
    id: batchId,
    providerId: snapshot.providerId,
    providerName: snapshot.providerName,
    providerSubtitle: snapshot.providerSubtitle,
    createdAt: snapshot.createdAt,
    billedUsdc: snapshot.billedUsdc,
    netPayableUsdc: snapshot.netPayableUsdc,
    savedUsdc: snapshot.savedUsdc,
    receipts: snapshot.receipts.map(({ id, requestId, tool, quotedPrice, verdict, reason }) =>
      ({ id, requestId, tool, quotedPrice, verdict, reason }),
    ),
  };
}

function storedSnapshots(): BatchSnapshot[] {
  const value: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? "[]");
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item?.id !== "string") return [];
    const snapshot = readBatchSnapshot(item, item.id);
    return snapshot ? [snapshot] : [];
  });
}

export function saveBatchSnapshot(batch: BatchSnapshot) {
  try {
    const recent = storedSnapshots().filter((snapshot) => snapshot.id !== batch.id);
    sessionStorage.setItem(storageKey, JSON.stringify([batch, ...recent].slice(0, maxSavedBatches)));
  } catch {
    // The detail page can still use the server record if storage is unavailable.
  }
}

export function loadBatchSnapshot(batchId: string) {
  try {
    return storedSnapshots().find((snapshot) => snapshot.id === batchId);
  } catch {
    return undefined;
  }
}
