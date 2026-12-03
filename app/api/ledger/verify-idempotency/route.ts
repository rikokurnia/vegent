import { NextResponse } from "next/server";
import { verifyBatchHashesOnChain } from "@/lib/vegent/ledger-client";
import { isEvmTransactionHash } from "@/lib/batch-data";
import { readStore } from "@/lib/vegent/store";

export const dynamic = "force-dynamic";

async function verifyIdempotency() {
  const store = await readStore();
  const settledIds = store.history.filter((item) => isEvmTransactionHash(item.hskTxHash)).map((item) => item.batchId);
  const uniqueCount = new Set(settledIds).size;
  const localDuplicates = settledIds.length - uniqueCount;

  const chainCheck = await verifyBatchHashesOnChain(settledIds);

  return {
    verified: chainCheck.rpcReachable && chainCheck.chainId === 177 && settledIds.length > 0 &&
      localDuplicates === 0 && chainCheck.onChainRecorded === settledIds.length,
    totalBatches: settledIds.length,
    uniqueBatchHashes: uniqueCount,
    duplicateCloses: localDuplicates + chainCheck.duplicateCloses,
    chainId: chainCheck.chainId,
    blockNumber: chainCheck.blockNumber,
    rpcReachable: chainCheck.rpcReachable,
    contractAddress: chainCheck.contractAddress,
    onChainChecked: chainCheck.onChainChecked,
    onChainRecorded: chainCheck.onChainRecorded,
  };
}

export async function GET() {
  const result = await verifyIdempotency();
  return NextResponse.json(result);
}

export async function POST() {
  const result = await verifyIdempotency();
  return NextResponse.json(result);
}
