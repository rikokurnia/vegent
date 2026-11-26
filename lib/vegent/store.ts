import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  BATCH_RECORDS,
  PROVIDER_AGENTS,
  SETTLEMENT_HISTORY,
  type BatchAuditRecord,
  type ProviderOverview,
  type SettlementHistoryItem,
} from "@/lib/batch-data";
import { getAgentSigner } from "./config";
import { computeBatchHash } from "./ledger-client";
import type { ExtendedBatchRecord, VegentStore, VegentWalletState } from "./types";

const STORE_PATH = path.join(process.cwd(), "data", "vegent-store.json");

const BATCH_ALIASES: Record<string, string> = {
  marketdata: "marketdata-batch-038",
  "web-research": "research-batch-037",
  research: "research-batch-037",
};

function buildInitialStore(): VegentStore {
  const { displayAddress } = getAgentSigner();
  const batches: Record<string, ExtendedBatchRecord> = {};

  for (const [id, record] of Object.entries(BATCH_RECORDS)) {
    batches[id] = {
      ...record,
      batchHash: computeBatchHash(id),
    };
  }

  for (const item of SETTLEMENT_HISTORY) {
    if (!batches[item.batchId]) {
      const isResearch = item.providerId === "web-research";
      const unitPrice = isResearch ? 0.02 : 0.01;
      const acceptedReceipts = Array.from({ length: item.acceptedCount }, (_, idx) => ({
        id: `${item.batchId}-a-${idx + 1}`,
        requestId: `req_${item.batchId.slice(-3)}${String(idx + 10).padStart(2, "0")}a${idx}`,
        tool: isResearch
          ? "extract_citations (HSP)"
          : idx % 2 === 0
            ? "get_price (BTC)"
            : "get_price (ETH)",
        quotedPrice: unitPrice,
        verdict: "accepted" as const,
      }));
      const rejectedReceipts = Array.from({ length: item.rejectedCount }, (_, idx) => ({
        id: `${item.batchId}-r-${idx + 1}`,
        requestId: idx === 0 ? acceptedReceipts[0].requestId : `req_${item.batchId.slice(-3)}9${idx}f`,
        tool: isResearch ? "search_sources (HSK)" : "get_price (ETH)",
        quotedPrice:
          idx === 0
            ? unitPrice
            : Number((item.savedUsdc - unitPrice * (item.rejectedCount - 1)).toFixed(2)) || unitPrice,
        verdict: "rejected" as const,
        reason: (idx === 0 ? "Duplicate call" : idx === 1 ? "Schema mismatch" : "Price exceeded") as
          | "Duplicate call"
          | "Schema mismatch"
          | "Price exceeded",
      }));

      batches[item.batchId] = {
        id: item.batchId,
        providerId: item.providerId,
        providerName: item.providerName,
        providerSubtitle: isResearch ? "Structured web research" : "Live market prices",
        createdAt: `${item.dateLabel} UTC+7`,
        billedUsdc: Number((item.netPaidUsdc + item.savedUsdc).toFixed(2)),
        netPayableUsdc: item.netPaidUsdc,
        savedUsdc: item.savedUsdc,
        hspSettlement: "settled",
        hspFlowId: item.hspFlowId,
        hskMainnetRecord: "settled",
        hskTxHash: item.hskTxHash,
        batchHash: computeBatchHash(item.batchId),
        receipts: [...acceptedReceipts, ...rejectedReceipts],
      };
    }
  }

  return {
    wallet: {
      address: displayAddress,
      balance: "44.42",
      perPayment: "5",
      perDay: "15",
      spentToday: "0.00",
    },
    batches,
    history: [...SETTLEMENT_HISTORY],
    batchCounter: 38,
    updatedAt: new Date().toISOString(),
  };
}

let writeLock: Promise<void> = Promise.resolve();

async function persistStore(store: VegentStore): Promise<void> {
  store.updatedAt = new Date().toISOString();
  await mkdir(path.dirname(STORE_PATH), { recursive: true });
  await writeFile(STORE_PATH, JSON.stringify(store, null, 2), "utf8");
}

export async function readStore(): Promise<VegentStore> {
  try {
    const raw = await readFile(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as VegentStore;
    if (parsed && parsed.batches && Array.isArray(parsed.history) && parsed.wallet) {
      const { displayAddress } = getAgentSigner();
      parsed.wallet.address = displayAddress;
      return parsed;
    }
  } catch {
    // Seed initial store on first access
  }
  const initial = buildInitialStore();
  await persistStore(initial);
  return initial;
}

export async function mutateStore<T>(fn: (store: VegentStore) => Promise<T> | T): Promise<T> {
  let result!: T;
  const next = writeLock.then(async () => {
    const store = await readStore();
    result = await fn(store);
    await persistStore(store);
  });
  writeLock = next.catch(() => {});
  await next;
  return result;
}

export async function getWalletState(): Promise<VegentWalletState> {
  const store = await readStore();
  return store.wallet;
}

export async function getBatchRecord(id: string): Promise<ExtendedBatchRecord | null> {
  const store = await readStore();
  const normalized = BATCH_ALIASES[id] ?? id;
  return store.batches[normalized] ?? null;
}

export async function getLatestPendingBatch(
  providerId?: "marketdata" | "web-research"
): Promise<ExtendedBatchRecord | null> {
  const store = await readStore();
  const pending = Object.values(store.batches).filter(
    (b) => b.hspSettlement === "pending" && (!providerId || b.providerId === providerId)
  );
  if (pending.length === 0) return null;
  return pending[pending.length - 1];
}

export async function getOverviewSnapshot(): Promise<{
  metrics: {
    totalSettledUsdc: string;
    overchargePreventedUsdc: string;
    batchesRecorded: number;
    networkLabel: string;
    duplicateCloses: number;
  };
  providers: ProviderOverview[];
  history: SettlementHistoryItem[];
  allBatches: BatchAuditRecord[];
}> {
  const store = await readStore();
  const baseTotalSettled = 142.8;
  const baseSaved = 28.45;
  const baseCount = 38;

  // Add delta from newly settled batches beyond the initial 6 history items
  const initialIds = new Set(SETTLEMENT_HISTORY.map((h) => h.batchId));
  const extraHistory = store.history.filter((h) => !initialIds.has(h.batchId));
  const extraPaid = extraHistory.reduce((s, h) => s + h.netPaidUsdc, 0);
  const extraSaved = extraHistory.reduce((s, h) => s + h.savedUsdc, 0);

  const latestByProvider = (pid: "marketdata" | "web-research", fallbackId: string) => {
    const matching = Object.values(store.batches).filter((b) => b.providerId === pid);
    return matching.length > 0 ? matching[matching.length - 1].id : fallbackId;
  };

  const providers: ProviderOverview[] = PROVIDER_AGENTS.map((p) => {
    const latestId = latestByProvider(p.id, p.latestBatchId);
    return {
      ...p,
      latestBatchId: latestId,
      detailHref: `/batch/${latestId}`,
    };
  });

  return {
    metrics: {
      totalSettledUsdc: `${(baseTotalSettled + extraPaid).toFixed(2)} USDC`,
      overchargePreventedUsdc: `${(baseSaved + extraSaved).toFixed(2)} USDC`,
      batchesRecorded: baseCount + extraHistory.length,
      networkLabel: "HSK Mainnet",
      duplicateCloses: 0,
    },
    providers,
    history: store.history,
    allBatches: Object.values(store.batches),
  };
}

export function formatUtcPlus7Label(date = new Date()): { dateLabel: string; createdAt: string; isoDate: string } {
  const utcPlus7 = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const m = months[utcPlus7.getUTCMonth()];
  const d = String(utcPlus7.getUTCDate()).padStart(2, "0");
  const y = utcPlus7.getUTCFullYear();
  const hh = String(utcPlus7.getUTCHours()).padStart(2, "0");
  const mm = String(utcPlus7.getUTCMinutes()).padStart(2, "0");
  const isoDate = utcPlus7.toISOString().slice(0, 10);
  const dateLabel = `${m} ${Number(d)}, ${y} · ${hh}:${mm}`;
  return {
    dateLabel,
    createdAt: `${dateLabel} UTC+7`,
    isoDate,
  };
}
