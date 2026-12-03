import type { Policy, Provider } from "@/app/(dashboard)/agent/agent-data";
import type { BatchAuditRecord, CallReceipt, RejectionReason, SettlementHistoryItem } from "@/lib/batch-data";

export interface ProviderTaskCall {
  id: string;
  requestId: string;
  tool: string;
  quotedPrice: number;
  httpStatus: number;
  schemaValid: boolean;
  payloadSummary?: string;
  data?: unknown;
}

export interface ProviderBatchResponse {
  providerId: Provider;
  providerName: string;
  sellerAddress: `0x${string}`;
  calls: ProviderTaskCall[];
  liveSummary: string;
  fetchedAt: string;
}

export interface AuditedCall extends ProviderTaskCall {
  verdict: "accepted" | "rejected";
  reason?: RejectionReason;
}

export interface AuditSummary {
  auditedCalls: AuditedCall[];
  receipts: CallReceipt[];
  acceptedCount: number;
  rejectedCount: number;
  billedUsdc: number;
  netPayableUsdc: number;
  savedUsdc: number;
  errorRate: number;
  shouldHold: boolean;
  holdReasons: string[];
}

export type HspSettlementStatus = "settled" | "ip_allowlist_pending" | "pending_confirmation" | "unavailable";

export interface Eip3009Authorization {
  from: `0x${string}`;
  to: `0x${string}`;
  value: string;
  validAfter: string;
  validBefore: string;
  nonce: `0x${string}`;
  signature: `0x${string}`;
  chainId: number;
  verifyingContract: `0x${string}`;
}

export interface HspSettlementResult {
  status: HspSettlementStatus;
  httpStatus?: number;
  flowId: string;
  receiptUrl?: string;
  message: string;
  eip3009: Eip3009Authorization;
}

export type HskLedgerStatus = "recorded_onchain" | "rpc_verified_no_contract" | "rpc_error";

export interface HskLedgerResult {
  status: HskLedgerStatus;
  chainId: number;
  blockNumber?: string;
  batchHash: `0x${string}`;
  contractAddress?: `0x${string}`;
  txHash?: `0x${string}`;
  proofUrl?: string;
  alreadySettledOnChain?: boolean;
  message: string;
}

export interface ExtendedBatchRecord extends BatchAuditRecord {
  batchHash?: `0x${string}`;
  outputSummary?: string;
  holdReasons?: string[];
  hspStatus?: HspSettlementStatus;
  hspStatusNote?: string;
  hspReceiptUrl?: string;
  hspSepoliaTxHash?: `0x${string}`;
  hskStatus?: HskLedgerStatus;
  hskStatusNote?: string;
}

export interface VegentWalletState {
  address: `0x${string}`;
  balance: string;
  perPayment: string;
  perDay: string;
  spentToday: string;
}

export interface VegentStore {
  wallet: VegentWalletState;
  batches: Record<string, ExtendedBatchRecord>;
  history: SettlementHistoryItem[];
  batchCounter: number;
  lastPolicy?: Policy;
  updatedAt: string;
}
