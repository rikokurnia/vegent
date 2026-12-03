import { randomUUID } from "node:crypto";
import type { Policy, Provider, Reply } from "@/app/(dashboard)/agent/agent-data";
import { snapshotBatch } from "./batch-snapshot";
import { auditBatchCalls } from "./auditor";
import { getAgentSigner, PROVIDER_SELLERS } from "./config";
import { executeHspSettlement } from "./hsp-client";
import { computeBatchHash, recordBatchOnHskMainnet } from "./ledger-client";
import { routeAgentChat } from "./llm-router";
import { runMarketDataAgent, runWebResearchAgent } from "./providers";
import { formatUtcPlus7Label, getBatchRecord, getLatestPendingBatch, mutateStore } from "./store";
import type { ExtendedBatchRecord } from "./types";

async function settleAuditedBatch(params: {
  batch: ExtendedBatchRecord;
  sellerAddress: `0x${string}`;
}): Promise<ExtendedBatchRecord> {
  if (params.batch.hspSettlement === "settled" || params.batch.hspStatus === "pending_confirmation") {
    return params.batch;
  }
  if (!getAgentSigner().hasConfiguredPrivateKey) {
    return { ...params.batch, hspStatus: "unavailable", hspStatusNote: "Live settlement requires a configured payment signer." };
  }

  const hsp = await executeHspSettlement({
    batchId: params.batch.id,
    sellerAddress: params.sellerAddress,
    netAmountUsdc: params.batch.netPayableUsdc,
    acceptedCount: params.batch.receipts.filter((r) => r.verdict === "accepted").length,
  });

  if (hsp.status !== "settled") {
    const updated: ExtendedBatchRecord = {
      ...params.batch,
      hspStatus: hsp.status,
      hspStatusNote: hsp.httpStatus === 403 && hsp.status === "ip_allowlist_pending"
        ? "HSP QA returned HTTP 403. The deployment IP may need allowlisting. No payment was confirmed."
        : hsp.message,
      ...(hsp.status === "pending_confirmation" ? { hspFlowId: hsp.flowId, hspReceiptUrl: hsp.receiptUrl } : {}),
    };
    await mutateStore((store) => { store.batches[updated.id] = updated; });
    return updated;
  }

  const acceptedCount = params.batch.receipts.filter((r) => r.verdict === "accepted").length;
  const rejectedCount = params.batch.receipts.filter((r) => r.verdict === "rejected").length;

  const ledger = await recordBatchOnHskMainnet({
    batchId: params.batch.id,
    sellerAddress: params.sellerAddress,
    acceptedCount,
    rejectedCount,
    netAmountUsdc: params.batch.netPayableUsdc,
    savedAmountUsdc: params.batch.savedUsdc,
    hspFlowId: hsp.flowId,
  });

  const timeMeta = formatUtcPlus7Label();

  const updated: ExtendedBatchRecord = {
    ...params.batch,
    batchHash: ledger.batchHash,
    hspSettlement: "settled",
    hspFlowId: hsp.flowId,
    hspStatus: hsp.status,
    hspStatusNote: hsp.message,
    hspReceiptUrl: hsp.receiptUrl,
    hskMainnetRecord: ledger.status === "recorded_onchain" ? "settled" : "pending",
    hskTxHash: ledger.txHash,
    hskStatus: ledger.status,
    hskStatusNote: ledger.message,
  };

  await mutateStore((store) => {
    const wasAlreadySettled = store.batches[updated.id]?.hspSettlement === "settled";
    store.batches[updated.id] = updated;

    if (!wasAlreadySettled) {
      const currentBal = Number(store.wallet.balance);
      const nextBal = Math.max(0, currentBal - updated.netPayableUsdc);
      store.wallet.balance = nextBal.toFixed(2);
      const nextSpent = Number(store.wallet.spentToday) + updated.netPayableUsdc;
      store.wallet.spentToday = nextSpent.toFixed(2);

      const existsInHistory = store.history.some((h) => h.batchId === updated.id);
      if (!existsInHistory) {
        store.history.unshift({
          batchId: updated.id,
          providerId: updated.providerId,
          providerName: updated.providerName,
          dateLabel: timeMeta.dateLabel,
          isoDate: timeMeta.isoDate,
          dateRangeBucket: "nov-dec",
          acceptedCount,
          rejectedCount,
          netPaidUsdc: updated.netPayableUsdc,
          savedUsdc: updated.savedUsdc,
          hspFlowId: hsp.flowId,
          hskTxHash: ledger.txHash ?? "",
          status: "Settled",
        });
      }
    }
  });

  return updated;
}

function buildSettlementReply(batch: ExtendedBatchRecord, acceptedCount: number, rejectedCount: number): Reply {
  if (batch.hspSettlement !== "settled") {
    return {
      kind: "held",
      batchId: batch.id,
      audit: snapshotBatch(batch),
      output: batch.outputSummary,
      text: batch.hspStatusNote ?? "This batch has not settled yet.",
    };
  }

  const hspNote = batch.hspStatusNote ? ` ${batch.hspStatusNote}` : "";

  const text =
    rejectedCount > 0
      ? `Settled ${acceptedCount} valid calls for $${batch.netPayableUsdc.toFixed(
          2
        )} USDC and rejected ${rejectedCount} bad charges ($${batch.savedUsdc.toFixed(
          2
        )} saved).${hspNote}`
      : `Delivered and settled ${acceptedCount} valid calls in one HSP batch ($${batch.netPayableUsdc.toFixed(
          2
        )} USDC).${hspNote}`;

  return {
    kind: "settled",
    text,
    output: batch.outputSummary,
    audit: snapshotBatch(batch),
    settlement: {
      batchId: batch.id,
      billed: batch.billedUsdc.toFixed(2),
      saved: batch.savedUsdc.toFixed(2),
      paid: batch.netPayableUsdc.toFixed(2),
      accepted: acceptedCount,
      rejected: rejectedCount,
      ...(batch.hspReceiptUrl ? { hspReceiptUrl: batch.hspReceiptUrl } : {}),
      ...(batch.hskTxHash ? { hskProofUrl: `https://hsk.blockscout.com/tx/${batch.hskTxHash}` } : {}),
    },
  };
}

export async function handleAgentChatTurn(params: {
  message: string;
  provider: Provider;
  testFaults: boolean;
  policy: Policy;
}): Promise<Reply> {
  const routed = await routeAgentChat(params.message, params.provider, params.policy);

  if (routed.intent === "qa") {
    return {
      kind: "message",
      text: routed.replyText,
    };
  }

  if (routed.intent === "reconcile_last") {
    const pending = await getLatestPendingBatch(params.provider);
    if (!pending) {
      return {
        kind: "message",
        text: `No pending batch found for ${
          params.provider === "marketdata" ? "MarketData Agent" : "Web Research Agent"
        }. Run a new task or toggle Test Faults to generate a held batch.`,
      };
    }

    const settled = await settleAuditedBatch({
      batch: pending,
      sellerAddress: PROVIDER_SELLERS[pending.providerId],
    });
    const accepted = settled.receipts.filter((r) => r.verdict === "accepted").length;
    const rejected = settled.receipts.filter((r) => r.verdict === "rejected").length;
    return buildSettlementReply(settled, accepted, rejected);
  }

  // Execute live Receiving Agent task
  const providerResponse =
    params.provider === "marketdata"
      ? await runMarketDataAgent({ prompt: params.message, testFaults: params.testFaults })
      : await runWebResearchAgent({ prompt: params.message, testFaults: params.testFaults });

  const audit = auditBatchCalls(providerResponse.calls, params.policy);
  const timeMeta = formatUtcPlus7Label();

  const batch = await mutateStore((store) => {
    store.batchCounter += 1;
    const seq = String(store.batchCounter).padStart(3, "0");
    const prefix = params.provider === "marketdata" ? "marketdata-batch" : "research-batch";
    // Vercel instances can seed identical counters. Keep their chain hashes distinct.
    const id = process.env.VERCEL ? `${prefix}-${randomUUID()}` : `${prefix}-${seq}`;

    const record: ExtendedBatchRecord = {
      id,
      providerId: providerResponse.providerId,
      providerName: providerResponse.providerName,
      providerSubtitle:
        providerResponse.providerId === "marketdata"
          ? "Live market prices"
          : "Structured web research",
      createdAt: timeMeta.createdAt,
      billedUsdc: audit.billedUsdc,
      netPayableUsdc: audit.netPayableUsdc,
      savedUsdc: audit.savedUsdc,
      receipts: audit.receipts,
      hspSettlement: "pending",
      hskMainnetRecord: "pending",
      batchHash: computeBatchHash(id),
      outputSummary: providerResponse.liveSummary,
      holdReasons: audit.holdReasons,
    };

    store.batches[id] = record;
    store.lastPolicy = params.policy;
    return record;
  });

  if (audit.shouldHold) {
    const reasonText = audit.holdReasons.join(" ");
    return {
      kind: "held",
      batchId: batch.id,
      audit: snapshotBatch(batch),
      output: providerResponse.liveSummary,
      text: `Batch ${batch.id} held for approval (${audit.acceptedCount} accepted, ${audit.rejectedCount} rejected · $${audit.savedUsdc.toFixed(
        2
      )} blocked). ${reasonText}`,
    };
  }

  const settled = await settleAuditedBatch({
    batch,
    sellerAddress: providerResponse.sellerAddress,
  });

  return buildSettlementReply(settled, audit.acceptedCount, audit.rejectedCount);
}

export async function runOrSettleBatchById(params: {
  batchId: string;
  liveMode: boolean;
}): Promise<ExtendedBatchRecord | null> {
  const existing = await getBatchRecord(params.batchId);
  if (!existing || !params.liveMode || existing.hspSettlement === "settled") return existing;

  const settled = await settleAuditedBatch({
    batch: existing,
    sellerAddress: PROVIDER_SELLERS[existing.providerId],
  });

  return settled;
}
