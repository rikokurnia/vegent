import type { Policy } from "@/app/(dashboard)/agent/agent-data";
import type { CallReceipt, RejectionReason } from "@/lib/batch-data";
import type { AuditSummary, AuditedCall, ProviderTaskCall } from "./types";

const MAX_ACCEPTABLE_ERROR_RATE = 0.2;

function roundUsdc(value: number): number {
  return Number(value.toFixed(2));
}

/**
 * Deterministic 4-guardrail auditor.
 * Only deterministic rules decide acceptance/rejection and hold/auto-settle eligibility.
 */
export function auditBatchCalls(
  calls: ProviderTaskCall[],
  policy: Policy,
  options?: { forceApprove?: boolean }
): AuditSummary {
  const maxUnitPrice = Number(policy.maxUnitPrice);
  const autoSettleLimit = Number(policy.autoSettleLimit);
  const seenRequestIds = new Set<string>();

  const auditedCalls: AuditedCall[] = calls.map((call) => {
    let reason: RejectionReason | undefined;

    // 1. Strict Schema Check
    if (policy.strictSchema && (call.httpStatus !== 200 || !call.schemaValid)) {
      reason = "Schema mismatch";
    }
    // 2. Deduplicate Retries
    else if (policy.deduplicate && seenRequestIds.has(call.requestId)) {
      reason = "Duplicate call";
    }
    // 3. Max Unit Price
    else if (
      policy.maxUnitPriceEnabled &&
      Number.isFinite(maxUnitPrice) &&
      call.quotedPrice > maxUnitPrice
    ) {
      reason = "Price exceeded";
    }

    seenRequestIds.add(call.requestId);

    return {
      ...call,
      verdict: reason ? "rejected" : "accepted",
      reason,
    };
  });

  const receipts: CallReceipt[] = auditedCalls.map((item) => ({
    id: item.id,
    requestId: item.requestId,
    tool: item.tool,
    quotedPrice: item.quotedPrice,
    verdict: item.verdict,
    ...(item.reason ? { reason: item.reason } : {}),
  }));

  const accepted = auditedCalls.filter((c) => c.verdict === "accepted");
  const rejected = auditedCalls.filter((c) => c.verdict === "rejected");

  const billedUsdc = roundUsdc(auditedCalls.reduce((sum, c) => sum + c.quotedPrice, 0));
  const netPayableUsdc = roundUsdc(accepted.reduce((sum, c) => sum + c.quotedPrice, 0));
  const savedUsdc = roundUsdc(billedUsdc - netPayableUsdc);
  const errorRate = auditedCalls.length > 0 ? rejected.length / auditedCalls.length : 0;

  // 4. Auto-Settle Limit (hold if auto-settle disabled, exceeds limit, or >20% errors)
  const holdReasons: string[] = [];
  if (!options?.forceApprove) {
    if (!policy.autoSettleEnabled) {
      holdReasons.push("Auto-Settle Limit is turned off; human approval required.");
    }
    if (Number.isFinite(autoSettleLimit) && netPayableUsdc > autoSettleLimit) {
      holdReasons.push(
        `Net payable ($${netPayableUsdc.toFixed(2)}) exceeds Auto-Settle Limit ($${autoSettleLimit.toFixed(2)}).`
      );
    }
    if (errorRate > MAX_ACCEPTABLE_ERROR_RATE) {
      holdReasons.push(
        `Rejection rate (${Math.round(errorRate * 100)}%) exceeds the 20% auto-settle threshold.`
      );
    }
  }
  if (accepted.length === 0) {
    holdReasons.push("Zero valid calls remain after audit; nothing to settle.");
  }

  return {
    auditedCalls,
    receipts,
    acceptedCount: accepted.length,
    rejectedCount: rejected.length,
    billedUsdc,
    netPayableUsdc,
    savedUsdc,
    errorRate,
    shouldHold: holdReasons.length > 0,
    holdReasons,
  };
}
