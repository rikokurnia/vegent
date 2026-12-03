import { createPublicClient, createWalletClient, http, keccak256, parseUnits, toHex } from "viem";
import { VEGENT_BATCH_LEDGER_ABI } from "./abi";
import {
  getAgentSigner,
  getLedgerContractAddress,
  HSK_BLOCKSCOUT_URL,
  HSK_MAINNET_CHAIN_ID,
  HSK_MAINNET_RPC,
  hskMainnet,
} from "./config";
import type { HskLedgerResult } from "./types";

export function computeBatchHash(batchId: string): `0x${string}` {
  return keccak256(toHex(batchId));
}

function getPublicClient() {
  return createPublicClient({
    chain: hskMainnet,
    transport: http(HSK_MAINNET_RPC, { timeout: 6000 }),
  });
}

export async function recordBatchOnHskMainnet(params: {
  batchId: string;
  sellerAddress: `0x${string}`;
  acceptedCount: number;
  rejectedCount: number;
  netAmountUsdc: number;
  savedAmountUsdc: number;
  hspFlowId: string;
}): Promise<HskLedgerResult> {
  const batchHash = computeBatchHash(params.batchId);
  const contractAddress = getLedgerContractAddress();
  const { account, hasConfiguredPrivateKey } = getAgentSigner();
  const publicClient = getPublicClient();

  try {
    const [chainId, blockNumber] = await Promise.all([
      publicClient.getChainId(),
      publicClient.getBlockNumber(),
    ]);

    if (!contractAddress) {
      return {
        status: "rpc_verified_no_contract",
        chainId,
        blockNumber: blockNumber.toString(),
        batchHash,
        message: `HSK Mainnet RPC verified (Chain ${chainId}, block #${blockNumber.toString()}). Set VEGENT_BATCH_LEDGER_ADDRESS to broadcast on-chain.`,
      };
    }

    const alreadySettled = await publicClient.readContract({
      address: contractAddress,
      abi: VEGENT_BATCH_LEDGER_ABI,
      functionName: "settledBatches",
      args: [batchHash],
    });

    if (alreadySettled) {
      return {
        status: "recorded_onchain",
        chainId,
        blockNumber: blockNumber.toString(),
        batchHash,
        contractAddress,
        alreadySettledOnChain: true,
        message: `BatchAlreadySettled guard confirmed on-chain at ${contractAddress}.`,
      };
    }

    if (!hasConfiguredPrivateKey) {
      return {
        status: "rpc_verified_no_contract",
        chainId,
        blockNumber: blockNumber.toString(),
        batchHash,
        contractAddress,
        message: `Contract ${contractAddress} verified on Chain ${chainId}; set funded VEGENT_AGENT_PRIVATE_KEY to broadcast tx.`,
      };
    }

    const walletClient = createWalletClient({
      account,
      chain: hskMainnet,
      transport: http(HSK_MAINNET_RPC, { timeout: 10000 }),
    });

    const netUnits = parseUnits(params.netAmountUsdc.toFixed(6), 6);
    const savedUnits = parseUnits(params.savedAmountUsdc.toFixed(6), 6);

    const txHash = await walletClient.writeContract({
      address: contractAddress,
      abi: VEGENT_BATCH_LEDGER_ABI,
      functionName: "recordBatchSettlement",
      args: [
        batchHash,
        account.address,
        params.sellerAddress,
        BigInt(params.acceptedCount),
        BigInt(params.rejectedCount),
        netUnits,
        savedUnits,
        params.hspFlowId,
      ],
    });

    const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash, timeout: 20_000 });
    if (receipt.status !== "success") {
      throw new Error("The HSK ledger transaction reverted.");
    }

    return {
      status: "recorded_onchain",
      chainId,
      blockNumber: receipt.blockNumber.toString(),
      batchHash,
      contractAddress,
      txHash,
      proofUrl: `${HSK_BLOCKSCOUT_URL}/tx/${txHash}`,
      message: `Recorded on HSK Mainnet (${txHash}).`,
    };
  } catch (err) {
    return {
      status: "rpc_error",
      chainId: HSK_MAINNET_CHAIN_ID,
      batchHash,
      contractAddress,
      message: err instanceof Error ? err.message : "HSK Mainnet RPC check failed",
    };
  }
}

export async function verifyBatchHashesOnChain(batchIds: string[]): Promise<{
  chainId: number;
  blockNumber?: string;
  contractAddress?: `0x${string}`;
  onChainChecked: number;
  onChainRecorded: number;
  duplicateCloses: number;
  rpcReachable: boolean;
}> {
  // The public deployment is safe to read without configuring a payment signer.
  const contractAddress = getLedgerContractAddress() ?? "0x754105d9f110c0c75e8e3a8eae37883282bc693e";
  const publicClient = getPublicClient();

  try {
    const [chainId, blockNumber] = await Promise.all([
      publicClient.getChainId(),
      publicClient.getBlockNumber(),
    ]);

    const checks = await Promise.all(
        batchIds.slice(0, 20).map((id) =>
          publicClient.readContract({
            address: contractAddress,
            abi: VEGENT_BATCH_LEDGER_ABI,
            functionName: "settledBatches",
            args: [computeBatchHash(id)],
          })
        )
    );

    return {
      chainId,
      blockNumber: blockNumber.toString(),
      contractAddress,
      onChainChecked: checks.length,
      onChainRecorded: checks.filter(Boolean).length,
      duplicateCloses: 0,
      rpcReachable: true,
    };
  } catch {
    return {
      chainId: HSK_MAINNET_CHAIN_ID,
      contractAddress,
      onChainChecked: 0,
      onChainRecorded: 0,
      duplicateCloses: 0,
      rpcReachable: false,
    };
  }
}
