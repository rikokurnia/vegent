export type ReceiptVerdict = "accepted" | "rejected";

export type RejectionReason =
  | "Schema mismatch"
  | "Duplicate call"
  | "Price exceeded";

export interface CallReceipt {
  id: string;
  requestId: string;
  tool: string;
  quotedPrice: number;
  verdict: ReceiptVerdict;
  reason?: RejectionReason;
}

export type SettlementState = "pending" | "settled";

export interface BatchAuditRecord {
  id: string;
  providerId: "marketdata" | "web-research";
  providerName: string;
  providerSubtitle: string;
  createdAt: string;
  billedUsdc: number;
  netPayableUsdc: number;
  savedUsdc: number;
  receipts: CallReceipt[];
  hspSettlement: SettlementState;
  hspFlowId?: string;
  hskMainnetRecord: SettlementState;
  hskTxHash?: string;
}

export interface ProviderOverview {
  id: "marketdata" | "web-research";
  name: string;
  subtitle: string;
  roleLabel: string;
  dotColor: string;
  detailHref: string;
  latestBatchId: string;
}

export interface SettlementHistoryItem {
  batchId: string;
  providerId: "marketdata" | "web-research";
  providerName: string;
  dateLabel: string;
  isoDate: string;
  dateRangeBucket: "nov-dec" | "late-nov" | "oct";
  acceptedCount: number;
  rejectedCount: number;
  netPaidUsdc: number;
  savedUsdc: number;
  hspFlowId: string;
  hskTxHash: string;
  status: "Settled" | "HSP unconfirmed";
}

export const BATCH_OVERVIEW_METRICS = {
  totalSettledUsdc: "142.80 USDC",
  overchargePreventedUsdc: "28.45 USDC",
  batchesRecorded: 38,
  networkLabel: "HSK Mainnet",
  duplicateCloses: 0,
};

export const PROVIDER_AGENTS: ProviderOverview[] = [
  {
    id: "marketdata",
    name: "MarketData Agent",
    subtitle: "Live market prices",
    roleLabel: "Receiving Agent",
    dotColor: "#1448f2",
    detailHref: "/batch/marketdata-batch-038",
    latestBatchId: "marketdata-batch-038",
  },
  {
    id: "web-research",
    name: "Web Research Agent",
    subtitle: "Structured web research",
    roleLabel: "Receiving Agent",
    dotColor: "#249aa8",
    detailHref: "/batch/research-batch-037",
    latestBatchId: "research-batch-037",
  },
];

export const SETTLEMENT_DATE_RANGES = [
  { value: "all", label: "Nov 1, 2026 – Dec 3, 2026" },
  { value: "late-nov", label: "Nov 18, 2026 – Nov 24, 2026" },
  { value: "oct", label: "Oct 1, 2026 – Oct 31, 2026" },
] as const;

export type SettlementDateRange = (typeof SETTLEMENT_DATE_RANGES)[number]["value"];

export const SETTLEMENT_HISTORY: SettlementHistoryItem[] = [
  {
    batchId: "research-batch-037",
    providerId: "web-research",
    providerName: "Web Research Agent",
    dateLabel: "Nov 24, 2026 · 09:42",
    isoDate: "2026-11-24",
    dateRangeBucket: "late-nov",
    acceptedCount: 8,
    rejectedCount: 2,
    netPaidUsdc: 0.16,
    savedUsdc: 0.06,
    hspFlowId: "hsp_qa_7b29e410",
    hskTxHash: "0x91e4b8c3f21a09447d2a1b6e4402d917e8838c2a",
    status: "Settled",
  },
  {
    batchId: "marketdata-batch-036",
    providerId: "marketdata",
    providerName: "MarketData Agent",
    dateLabel: "Nov 22, 2026 · 18:15",
    isoDate: "2026-11-22",
    dateRangeBucket: "late-nov",
    acceptedCount: 12,
    rejectedCount: 2,
    netPaidUsdc: 0.12,
    savedUsdc: 0.06,
    hspFlowId: "hsp_qa_54c19a03",
    hskTxHash: "0x44f0a21c8e7b19488c12f4a90233b719d4117e91",
    status: "Settled",
  },
  {
    batchId: "research-batch-035",
    providerId: "web-research",
    providerName: "Web Research Agent",
    dateLabel: "Nov 19, 2026 · 14:08",
    isoDate: "2026-11-19",
    dateRangeBucket: "late-nov",
    acceptedCount: 9,
    rejectedCount: 1,
    netPaidUsdc: 0.18,
    savedUsdc: 0.04,
    hspFlowId: "hsp_qa_38d0c772",
    hskTxHash: "0x82b7105e3a9d6104fa93c210e7741b88a0925c4f",
    status: "Settled",
  },
  {
    batchId: "marketdata-batch-034",
    providerId: "marketdata",
    providerName: "MarketData Agent",
    dateLabel: "Nov 12, 2026 · 11:27",
    isoDate: "2026-11-12",
    dateRangeBucket: "nov-dec",
    acceptedCount: 15,
    rejectedCount: 3,
    netPaidUsdc: 0.15,
    savedUsdc: 0.09,
    hspFlowId: "hsp_qa_19a84f55",
    hskTxHash: "0x3c91d480b2f76a1903de81a24f509c7e22146a0d",
    status: "Settled",
  },
  {
    batchId: "marketdata-batch-033",
    providerId: "marketdata",
    providerName: "MarketData Agent",
    dateLabel: "Nov 05, 2026 · 16:50",
    isoDate: "2026-11-05",
    dateRangeBucket: "nov-dec",
    acceptedCount: 10,
    rejectedCount: 1,
    netPaidUsdc: 0.1,
    savedUsdc: 0.05,
    hspFlowId: "hsp_qa_07e31b29",
    hskTxHash: "0x6a09e24c71d85b3391af40c82e61d73b85902f14",
    status: "Settled",
  },
  {
    batchId: "research-batch-030",
    providerId: "web-research",
    providerName: "Web Research Agent",
    dateLabel: "Oct 27, 2026 · 13:04",
    isoDate: "2026-10-27",
    dateRangeBucket: "oct",
    acceptedCount: 8,
    rejectedCount: 2,
    netPaidUsdc: 0.16,
    savedUsdc: 0.07,
    hspFlowId: "hsp_qa_91c22d84",
    hskTxHash: "0x1d48a77b9c302e5581bd09f34a62c810e9473b22",
    status: "Settled",
  },
];

export const BATCH_RECORDS: Record<string, BatchAuditRecord> = {
  "marketdata-batch-038": {
    id: "marketdata-batch-038",
    providerId: "marketdata",
    providerName: "MarketData Agent",
    providerSubtitle: "Live market prices",
    createdAt: "Nov 24, 2026 · 10:48 UTC+7",
    billedUsdc: 0.14,
    netPayableUsdc: 0.07,
    savedUsdc: 0.07,
    hspSettlement: "pending",
    hskMainnetRecord: "pending",
    receipts: [
      { id: "r1", requestId: "req_8f3a9e2b", tool: "get_price (BTC)", quotedPrice: 0.01, verdict: "accepted" },
      { id: "r2", requestId: "req_b1c4d99b", tool: "get_price (ETH)", quotedPrice: 0.01, verdict: "accepted" },
      { id: "r3", requestId: "req_d2e67a11", tool: "get_price (BTC)", quotedPrice: 0.01, verdict: "accepted" },
      { id: "r4", requestId: "req_fa5b320e", tool: "get_price (ETH)", quotedPrice: 0.01, verdict: "accepted" },
      { id: "r5", requestId: "req_9180c7dd", tool: "get_price (BTC)", quotedPrice: 0.01, verdict: "accepted" },
      { id: "r6", requestId: "req_4d9e1c22", tool: "get_price (ETH)", quotedPrice: 0.01, verdict: "accepted" },
      { id: "r7", requestId: "req_7a6d11f0", tool: "get_price (BTC)", quotedPrice: 0.01, verdict: "accepted" },
      {
        id: "r8",
        requestId: "req_b1c4d99b",
        tool: "get_price (ETH)",
        quotedPrice: 0.01,
        verdict: "rejected",
        reason: "Schema mismatch",
      },
      {
        id: "r9",
        requestId: "req_d2e67a11",
        tool: "get_price (BTC)",
        quotedPrice: 0.01,
        verdict: "rejected",
        reason: "Duplicate call",
      },
      {
        id: "r10",
        requestId: "req_c8f5e770",
        tool: "get_price (ETH)",
        quotedPrice: 0.05,
        verdict: "rejected",
        reason: "Price exceeded",
      },
    ],
  },
  "research-batch-037": {
    id: "research-batch-037",
    providerId: "web-research",
    providerName: "Web Research Agent",
    providerSubtitle: "Structured web research",
    createdAt: "Nov 24, 2026 · 09:42 UTC+7",
    billedUsdc: 0.22,
    netPayableUsdc: 0.16,
    savedUsdc: 0.06,
    hspSettlement: "settled",
    hspFlowId: "hsp_qa_7b29e410",
    hskMainnetRecord: "settled",
    hskTxHash: "0x91e4b8c3f21a09447d2a1b6e4402d917e8838c2a",
    receipts: [
      { id: "w1", requestId: "req_3a19c4d0", tool: "search_sources (HSK)", quotedPrice: 0.02, verdict: "accepted" },
      { id: "w2", requestId: "req_5c82e11a", tool: "extract_citations (HSP)", quotedPrice: 0.02, verdict: "accepted" },
      { id: "w3", requestId: "req_7f04b82c", tool: "verify_endpoint (A2A)", quotedPrice: 0.02, verdict: "accepted" },
      { id: "w4", requestId: "req_9a61d205", tool: "summarize_brief (EIP-3009)", quotedPrice: 0.02, verdict: "accepted" },
      { id: "w5", requestId: "req_b420f918", tool: "search_sources (Blockscout)", quotedPrice: 0.02, verdict: "accepted" },
      { id: "w6", requestId: "req_d813a64e", tool: "extract_citations (USDC)", quotedPrice: 0.02, verdict: "accepted" },
      { id: "w7", requestId: "req_e295c07b", tool: "verify_endpoint (MCP)", quotedPrice: 0.02, verdict: "accepted" },
      { id: "w8", requestId: "req_f147b392", tool: "summarize_brief (Chain 177)", quotedPrice: 0.02, verdict: "accepted" },
      {
        id: "w9",
        requestId: "req_5c82e11a",
        tool: "extract_citations (HSP)",
        quotedPrice: 0.02,
        verdict: "rejected",
        reason: "Duplicate call",
      },
      {
        id: "w10",
        requestId: "req_a904e55f",
        tool: "search_sources (HSK)",
        quotedPrice: 0.04,
        verdict: "rejected",
        reason: "Price exceeded",
      },
    ],
  },
  "marketdata-batch-036": {
    id: "marketdata-batch-036",
    providerId: "marketdata",
    providerName: "MarketData Agent",
    providerSubtitle: "Live market prices",
    createdAt: "Nov 22, 2026 · 18:15 UTC+7",
    billedUsdc: 0.18,
    netPayableUsdc: 0.12,
    savedUsdc: 0.06,
    hspSettlement: "settled",
    hspFlowId: "hsp_qa_54c19a03",
    hskMainnetRecord: "settled",
    hskTxHash: "0x44f0a21c8e7b19488c12f4a90233b719d4117e91",
    receipts: [
      { id: "m36-1", requestId: "req_11a8b2c0", tool: "get_price (HSK)", quotedPrice: 0.01, verdict: "accepted" },
      { id: "m36-2", requestId: "req_22b9c3d1", tool: "get_price (BTC)", quotedPrice: 0.01, verdict: "accepted" },
      { id: "m36-3", requestId: "req_33c0d4e2", tool: "get_price (ETH)", quotedPrice: 0.01, verdict: "accepted" },
      { id: "m36-4", requestId: "req_44d1e5f3", tool: "get_spread (HSK/USDT)", quotedPrice: 0.01, verdict: "accepted" },
      { id: "m36-5", requestId: "req_55e2f6a4", tool: "get_price (BTC)", quotedPrice: 0.01, verdict: "accepted" },
      { id: "m36-6", requestId: "req_66f3a7b5", tool: "get_price (ETH)", quotedPrice: 0.01, verdict: "accepted" },
      { id: "m36-7", requestId: "req_77a4b8c6", tool: "get_price (HSK)", quotedPrice: 0.01, verdict: "accepted" },
      { id: "m36-8", requestId: "req_88b5c9d7", tool: "get_spread (BTC/USDC)", quotedPrice: 0.01, verdict: "accepted" },
      { id: "m36-9", requestId: "req_99c6d0e8", tool: "get_price (ETH)", quotedPrice: 0.01, verdict: "accepted" },
      { id: "m36-10", requestId: "req_00d7e1f9", tool: "get_price (BTC)", quotedPrice: 0.01, verdict: "accepted" },
      { id: "m36-11", requestId: "req_12e8f2a0", tool: "get_price (HSK)", quotedPrice: 0.01, verdict: "accepted" },
      { id: "m36-12", requestId: "req_23f9a3b1", tool: "get_price (ETH)", quotedPrice: 0.01, verdict: "accepted" },
      {
        id: "m36-13",
        requestId: "req_34a0b4c2",
        tool: "get_price (BTC)",
        quotedPrice: 0.05,
        verdict: "rejected",
        reason: "Price exceeded",
      },
      {
        id: "m36-14",
        requestId: "req_45b1c5d3",
        tool: "get_spread (HSK/USDT)",
        quotedPrice: 0.01,
        verdict: "rejected",
        reason: "Schema mismatch",
      },
    ],
  },
};

const BATCH_ALIASES: Record<string, string> = {
  marketdata: "marketdata-batch-038",
  "web-research": "research-batch-037",
  research: "research-batch-037",
};

export function resolveBatchRecord(id: string): BatchAuditRecord | null {
  const normalized = BATCH_ALIASES[id] ?? id;
  if (BATCH_RECORDS[normalized]) {
    return BATCH_RECORDS[normalized];
  }

  const historyMatch = SETTLEMENT_HISTORY.find((item) => item.batchId === normalized);
  if (!historyMatch) return null;

  const isResearch = historyMatch.providerId === "web-research";
  const unitPrice = isResearch ? 0.02 : 0.01;
  const acceptedReceipts: CallReceipt[] = Array.from(
    { length: historyMatch.acceptedCount },
    (_, idx) => ({
      id: `${normalized}-a-${idx + 1}`,
      requestId: `req_${normalized.slice(-3)}${String(idx + 10).padStart(2, "0")}a${idx}`,
      tool: isResearch ? "extract_citations (HSP)" : idx % 2 === 0 ? "get_price (BTC)" : "get_price (ETH)",
      quotedPrice: unitPrice,
      verdict: "accepted",
    })
  );

  const rejectedReceipts: CallReceipt[] = Array.from(
    { length: historyMatch.rejectedCount },
    (_, idx) => ({
      id: `${normalized}-r-${idx + 1}`,
      requestId: idx === 0 ? acceptedReceipts[0].requestId : `req_${normalized.slice(-3)}9${idx}f`,
      tool: isResearch ? "search_sources (HSK)" : "get_price (ETH)",
      quotedPrice: idx === 0 ? unitPrice : Number((historyMatch.savedUsdc - unitPrice * (historyMatch.rejectedCount - 1)).toFixed(2)) || unitPrice,
      verdict: "rejected",
      reason: idx === 0 ? "Duplicate call" : idx === 1 ? "Schema mismatch" : "Price exceeded",
    })
  );

  return {
    id: historyMatch.batchId,
    providerId: historyMatch.providerId,
    providerName: historyMatch.providerName,
    providerSubtitle: isResearch ? "Structured web research" : "Live market prices",
    createdAt: `${historyMatch.dateLabel} UTC+7`,
    billedUsdc: Number((historyMatch.netPaidUsdc + historyMatch.savedUsdc).toFixed(2)),
    netPayableUsdc: historyMatch.netPaidUsdc,
    savedUsdc: historyMatch.savedUsdc,
    hspSettlement: "settled",
    hspFlowId: historyMatch.hspFlowId,
    hskMainnetRecord: "settled",
    hskTxHash: historyMatch.hskTxHash,
    receipts: [...acceptedReceipts, ...rejectedReceipts],
  };
}

export function formatShortHash(hash: string): string {
  if (hash.length <= 14) return hash;
  return `${hash.slice(0, 6)}...${hash.slice(-4)}`;
}

export function formatUsd(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

export function isHskTransactionHash(value?: string): value is `0x${string}` {
  return typeof value === "string" && /^0x[\da-f]{64}$/i.test(value);
}
