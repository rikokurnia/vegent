import { randomBytes } from "node:crypto";
import { parseUnits } from "viem";
import {
  DEFAULT_USDC_TOKEN_ADDRESS,
  getAgentSigner,
  HSK_MAINNET_CHAIN_ID,
  HSP_MCP_URL,
} from "./config";
import type { Eip3009Authorization, HspSettlementResult } from "./types";

const EIP3009_TYPES = {
  TransferWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
} as const;

async function signEip3009Mandate(params: {
  seller: `0x${string}`;
  amountUsdc: number;
  chainId?: number;
  verifyingContract?: `0x${string}`;
}): Promise<Eip3009Authorization> {
  const { account } = getAgentSigner();
  const chainId = params.chainId ?? HSK_MAINNET_CHAIN_ID;
  const verifyingContract = params.verifyingContract ?? DEFAULT_USDC_TOKEN_ADDRESS;
  const value = parseUnits(params.amountUsdc.toFixed(6), 6);
  const nowSec = Math.floor(Date.now() / 1000);
  const validAfter = BigInt(Math.max(0, nowSec - 60));
  const validBefore = BigInt(nowSec + 300);
  const nonce = `0x${randomBytes(32).toString("hex")}` as `0x${string}`;

  const signature = await account.signTypedData({
    domain: {
      name: "USD Coin",
      version: "2",
      chainId,
      verifyingContract,
    },
    types: EIP3009_TYPES,
    primaryType: "TransferWithAuthorization",
    message: {
      from: account.address,
      to: params.seller,
      value,
      validAfter,
      validBefore,
      nonce,
    },
  });

  return {
    from: account.address,
    to: params.seller,
    value: value.toString(),
    validAfter: validAfter.toString(),
    validBefore: validBefore.toString(),
    nonce,
    signature,
    chainId,
    verifyingContract,
  };
}

async function callHspMcp(
  method: string,
  params: Record<string, unknown>
): Promise<{ ok: true; data: unknown } | { ok: false; httpStatus?: number; error: string }> {
  try {
    const response = await fetch(HSP_MCP_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: Date.now(),
        method,
        params,
      }),
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });

    if (!response.ok) {
      return {
        ok: false,
        httpStatus: response.status,
        error: `HSP QA MCP returned HTTP ${response.status}`,
      };
    }

    const payload = (await response.json()) as { result?: unknown; error?: { message?: string } };
    if (payload.error) {
      return {
        ok: false,
        httpStatus: response.status,
        error: payload.error.message || "HSP MCP RPC error",
      };
    }

    return { ok: true, data: payload.result };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "HSP QA MCP request failed",
    };
  }
}

export async function probeHspMcpHealth(): Promise<{
  reachable: boolean;
  httpStatus?: number;
  status: "ready" | "ip_allowlist_pending" | "unavailable";
  message: string;
}> {
  const res = await callHspMcp("tools/call", {
    name: "get_chain_config",
    arguments: {},
  });
  if (res.ok) {
    return {
      reachable: true,
      httpStatus: 200,
      status: "ready",
      message: "HSP QA MCP online",
    };
  }
  if (res.httpStatus === 403) {
    return {
      reachable: false,
      httpStatus: 403,
      status: "ip_allowlist_pending",
      message: "HSP QA MCP returned HTTP 403 (pending IP allowlist)",
    };
  }
  return {
    reachable: false,
    httpStatus: res.httpStatus,
    status: "unavailable",
    message: res.error,
  };
}

export async function executeHspSettlement(params: {
  batchId: string;
  sellerAddress: `0x${string}`;
  netAmountUsdc: number;
  acceptedCount: number;
}): Promise<HspSettlementResult> {
  const eip3009 = await signEip3009Mandate({
    seller: params.sellerAddress,
    amountUsdc: params.netAmountUsdc,
  });

  const fallbackFlowId = `hsp_qa_${eip3009.nonce.slice(2, 10)}`;

  // Step 1: Query chain config via HSP MCP
  const chainConfig = await callHspMcp("tools/call", {
    name: "get_chain_config",
    arguments: { chainId: HSK_MAINNET_CHAIN_ID },
  });

  if (!chainConfig.ok) {
    if (chainConfig.httpStatus === 403) {
      return {
        status: "ip_allowlist_pending",
        httpStatus: 403,
        flowId: fallbackFlowId,
        message:
          "EIP-3009 TransferWithAuthorization signed locally; HSP QA MCP returned HTTP 403 (pending IP allowlist).",
        eip3009,
      };
    }

    return {
      status: "unavailable",
      httpStatus: chainConfig.httpStatus,
      flowId: fallbackFlowId,
      message: `EIP-3009 signed locally; HSP QA MCP unreachable (${chainConfig.error}).`,
      eip3009,
    };
  }

  // Step 2: create_order -> prepare_payment -> submit_payment
  const order = await callHspMcp("tools/call", {
    name: "create_order",
    arguments: {
      referenceId: params.batchId,
      amount: params.netAmountUsdc.toFixed(2),
      currency: "USDC",
      itemCount: params.acceptedCount,
      recipient: params.sellerAddress,
    },
  });

  if (!order.ok) {
    return {
      status: order.httpStatus === 403 ? "ip_allowlist_pending" : "unavailable",
      httpStatus: order.httpStatus,
      flowId: fallbackFlowId,
      message: order.error,
      eip3009,
    };
  }

  const orderData = (order.data ?? {}) as Record<string, unknown>;
  const orderId = typeof orderData.orderId === "string" ? orderData.orderId : params.batchId;

  await callHspMcp("tools/call", {
    name: "prepare_payment",
    arguments: { orderId, payer: eip3009.from },
  });

  const submitted = await callHspMcp("tools/call", {
    name: "submit_payment",
    arguments: {
      orderId,
      authorization: eip3009,
    },
  });

  const submittedData = (submitted.ok ? submitted.data : {}) as Record<string, unknown>;
  const flowId =
    typeof submittedData.flowId === "string" ? submittedData.flowId : fallbackFlowId;
  const receiptUrl =
    typeof submittedData.receiptUrl === "string" ? submittedData.receiptUrl : undefined;

  return {
    status: submitted.ok ? "settled" : "unavailable",
    httpStatus: submitted.ok ? 200 : submitted.httpStatus,
    flowId,
    receiptUrl,
    message: submitted.ok
      ? `Settled ${params.netAmountUsdc.toFixed(2)} USDC via HSP QA MCP (${flowId}).`
      : submitted.error,
    eip3009,
  };
}
