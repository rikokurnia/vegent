import { readBatchSnapshot, type BatchSnapshot } from "@/lib/vegent/batch-snapshot";

export type Provider = "marketdata" | "web-research";

export type Policy = {
  maxUnitPrice: string;
  maxUnitPriceEnabled: boolean;
  strictSchema: boolean;
  deduplicate: boolean;
  autoSettleLimit: string;
  autoSettleEnabled: boolean;
};

export const defaultPolicy: Policy = {
  maxUnitPrice: "0.01",
  maxUnitPriceEnabled: true,
  strictSchema: true,
  deduplicate: true,
  autoSettleLimit: "1.00",
  autoSettleEnabled: true,
};

export const policyStorageKey = "vegent.agent.policy";
export const moneyFormat = /^\d{1,8}(?:\.\d{1,2})?$/;

export function readPolicy(value: string | null): Policy {
  if (!value) return defaultPolicy;
  const saved: Partial<Policy> | null = JSON.parse(value);
  if (!saved) return defaultPolicy;

  return {
    maxUnitPrice: typeof saved.maxUnitPrice === "string" && moneyFormat.test(saved.maxUnitPrice)
      ? saved.maxUnitPrice : defaultPolicy.maxUnitPrice,
    maxUnitPriceEnabled: saved.maxUnitPriceEnabled !== false,
    strictSchema: saved.strictSchema !== false,
    deduplicate: saved.deduplicate !== false,
    autoSettleLimit: typeof saved.autoSettleLimit === "string" && moneyFormat.test(saved.autoSettleLimit)
      ? saved.autoSettleLimit : defaultPolicy.autoSettleLimit,
    autoSettleEnabled: saved.autoSettleEnabled !== false,
  };
}

export type Wallet = {
  balance: string;
  perPayment: string;
  perDay: string;
};

export const previewWallet: Wallet = { balance: "44.42", perPayment: "5", perDay: "15" };

export type Settlement = {
  batchId: string;
  billed: string;
  saved: string;
  paid: string;
  accepted: number;
  rejected: number;
  hspReceiptUrl?: string;
  hskProofUrl?: string;
};

export type Reply =
  | { kind: "message"; text: string; output?: string }
  | { kind: "held"; text: string; output?: string; batchId: string; audit?: BatchSnapshot }
  | { kind: "settled"; text: string; output?: string; settlement: Settlement; audit?: BatchSnapshot };

export const previewReply: Extract<Reply, { kind: "settled" }> = {
  kind: "settled",
  text: "Sample market data delivered. The audit rejected 3 charges and accepted 7 valid calls.",
  output: "Sample quotes · BTC $94,590.30 · ETH $3,178.42 · HSK $0.18",
  settlement: {
    batchId: "marketdata-batch-038",
    billed: "0.14",
    saved: "0.07",
    paid: "0.07",
    accepted: 7,
    rejected: 3,
  },
};

export function batchPath(id: string) {
  return `/batch/${encodeURIComponent(id)}`;
}

export function proofLink(value: string | undefined) {
  if (typeof value !== "string" || !value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === "https:") return url.href;
  } catch {
    return undefined;
  }
}

function isBatchId(value: unknown): value is string {
  return typeof value === "string" && /^[\w-]{1,128}$/.test(value);
}

function isMoney(value: unknown): value is string {
  return typeof value === "string" && moneyFormat.test(value);
}

export function readReply(value: unknown): Reply {
  const reply = value as Partial<Reply> | null;
  if (reply && typeof reply.text === "string" && (reply.output === undefined || typeof reply.output === "string")) {
    if (reply.kind === "message") return { kind: "message", text: reply.text, output: reply.output };
    if (reply.kind === "held" && isBatchId(reply.batchId)) {
      return {
        kind: "held", text: reply.text, output: reply.output, batchId: reply.batchId,
        audit: readBatchSnapshot(reply.audit, reply.batchId),
      };
    }
    if (reply.kind === "settled") {
      const result = reply.settlement;
      if (
        result && isBatchId(result.batchId) && isMoney(result.billed) &&
        isMoney(result.saved) && isMoney(result.paid) &&
        Number.isSafeInteger(result.accepted) && result.accepted >= 0 &&
        Number.isSafeInteger(result.rejected) && result.rejected >= 0
      ) {
        return {
          kind: "settled", text: reply.text, output: reply.output, settlement: result,
          audit: readBatchSnapshot(reply.audit, result.batchId),
        };
      }
    }
  }
  throw new Error("Vegent returned a response this workspace couldn’t read.");
}
