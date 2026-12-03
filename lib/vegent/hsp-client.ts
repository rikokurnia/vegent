import { randomBytes, randomUUID } from "node:crypto";
import dns from "node:dns";
import https from "node:https";
import { createPublicClient, http, parseUnits } from "viem";
import {
  DEFAULT_USDC_TOKEN_ADDRESS,
  getAgentSigner,
  HSK_MAINNET_CHAIN_ID,
  HSP_MCP_URL,
} from "./config";
import type { Eip3009Authorization, HspSettlementResult } from "./types";

dns.setDefaultResultOrder("ipv4first");

const ipv4Agent = new https.Agent({
  family: 4,
  keepAlive: true,
});

const MERCHANT_NAME = process.env.HSP_MERCHANT_NAME?.trim() || "Vegent";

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

interface HttpIpv4Response {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

function requestIpv4(
  urlStr: string,
  options: {
    method: "GET" | "POST";
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
  }
): Promise<HttpIpv4Response> {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const req = https.request(
      {
        hostname: url.hostname,
        port: url.port || 443,
        path: `${url.pathname}${url.search}`,
        method: options.method,
        agent: ipv4Agent,
        family: 4,
        headers: options.headers,
        timeout: options.timeoutMs ?? 12_000,
      },
      (res) => {
        let raw = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          raw += chunk;
        });
        res.on("end", () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: raw,
          });
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error("HSP QA MCP request timed out"));
    });
    req.on("error", reject);

    if (options.body) {
      req.write(options.body);
    }
    req.end();
  });
}

function parseMcpEnvelope(raw: string): {
  result?: unknown;
  error?: { code?: number; message?: string };
} {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  const dataLines = trimmed
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .filter(Boolean);

  if (dataLines.length > 0) {
    return JSON.parse(dataLines[dataLines.length - 1]) as {
      result?: unknown;
      error?: { code?: number; message?: string };
    };
  }
  return JSON.parse(trimmed) as {
    result?: unknown;
    error?: { code?: number; message?: string };
  };
}

function extractToolPayload(mcpResult: unknown): Record<string, unknown> {
  if (!mcpResult || typeof mcpResult !== "object") return {};
  const res = mcpResult as {
    isError?: boolean;
    structuredContent?: Record<string, unknown>;
    content?: Array<{ type?: string; text?: string }>;
  };

  if (res.structuredContent && typeof res.structuredContent === "object") {
    return res.structuredContent;
  }

  const text = res.content?.find((c) => c.type === "text" && typeof c.text === "string")?.text;
  if (text) {
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (parsed && typeof parsed === "object") return parsed;
    } catch {
      return { text };
    }
  }

  return mcpResult as Record<string, unknown>;
}

function extractToolError(mcpResult: unknown): string | undefined {
  if (!mcpResult || typeof mcpResult !== "object") return undefined;
  const res = mcpResult as {
    isError?: boolean;
    content?: Array<{ type?: string; text?: string }>;
  };
  if (!res.isError) return undefined;
  return res.content?.map((c) => c.text).filter(Boolean).join(" ") || "HSP tool returned an error";
}

class HspMcpSession {
  private sessionId?: string;

  async rpc(
    method: string,
    params?: Record<string, unknown>,
    id?: number
  ): Promise<{ ok: true; status: number; data: unknown } | { ok: false; status: number; error: string }> {
    const res = await requestIpv4(HSP_MCP_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        ...(this.sessionId ? { "mcp-session-id": this.sessionId } : {}),
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        ...(id !== undefined ? { id } : {}),
        method,
        ...(params !== undefined ? { params } : {}),
      }),
    });

    const sidHeader = res.headers["mcp-session-id"];
    if (typeof sidHeader === "string" && sidHeader) {
      this.sessionId = sidHeader;
    }

    if (res.status < 200 || res.status >= 300) {
      return {
        ok: false,
        status: res.status,
        error: `HSP QA MCP returned HTTP ${res.status}`,
      };
    }

    if (!res.body.trim()) {
      return { ok: true, status: res.status, data: {} };
    }

    const envelope = parseMcpEnvelope(res.body);
    if (envelope.error) {
      return {
        ok: false,
        status: res.status,
        error: envelope.error.message || "HSP MCP RPC error",
      };
    }

    return { ok: true, status: res.status, data: envelope.result };
  }

  async initialize(): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
    const init = await this.rpc(
      "initialize",
      {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "vegent", version: "1.0.0" },
      },
      1
    );
    if (!init.ok) return init;

    await this.rpc("notifications/initialized");
    return { ok: true };
  }

  async callTool(
    name: string,
    args: Record<string, unknown>,
    id: number
  ): Promise<
    | { ok: true; data: Record<string, unknown> }
    | { ok: false; status: number; error: string; data?: Record<string, unknown> }
  > {
    const res = await this.rpc("tools/call", { name, arguments: args }, id);
    if (!res.ok) return res;

    const payload = extractToolPayload(res.data);
    const toolErr = extractToolError(res.data);
    if (toolErr) {
      return { ok: false, status: res.status, error: toolErr, data: payload };
    }

    return { ok: true, data: payload };
  }
}

async function signFallbackEip3009(params: {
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

export async function listHspTools(): Promise<{
  ok: boolean;
  tools: string[];
  error?: string;
}> {
  try {
    const session = new HspMcpSession();
    const init = await session.initialize();
    if (!init.ok) return { ok: false, tools: [], error: init.error };

    const list = await session.rpc("tools/list", {}, 2);
    if (!list.ok) return { ok: false, tools: [], error: list.error };

    const toolsRaw = (list.data as { tools?: Array<{ name?: string }> })?.tools ?? [];
    return {
      ok: true,
      tools: toolsRaw.map((t) => t.name).filter((n): n is string => Boolean(n)),
    };
  } catch (err) {
    return {
      ok: false,
      tools: [],
      error: err instanceof Error ? err.message : "Failed to list HSP tools",
    };
  }
}

export async function probeHspMcpHealth(): Promise<{
  reachable: boolean;
  httpStatus?: number;
  status: "ready" | "ip_allowlist_pending" | "unavailable";
  message: string;
}> {
  try {
    const healthUrl = new URL("/health", HSP_MCP_URL).href;
    const health = await requestIpv4(healthUrl, { method: "GET", timeoutMs: 5000 });
    if (health.status === 403) {
      return {
        reachable: false,
        httpStatus: 403,
        status: "ip_allowlist_pending",
        message: "HSP QA MCP returned HTTP 403 (pending IP allowlist)",
      };
    }
    if (health.status === 200) {
      return {
        reachable: true,
        httpStatus: 200,
        status: "ready",
        message: "HSP QA MCP online (IPv4)",
      };
    }

    const session = new HspMcpSession();
    const init = await session.initialize();
    if (init.ok) {
      return {
        reachable: true,
        httpStatus: 200,
        status: "ready",
        message: "HSP QA MCP online (IPv4)",
      };
    }
    return {
      reachable: false,
      httpStatus: init.status,
      status: init.status === 403 ? "ip_allowlist_pending" : "unavailable",
      message: init.error,
    };
  } catch (err) {
    return {
      reachable: false,
      status: "unavailable",
      message: err instanceof Error ? err.message : "HSP QA MCP unreachable",
    };
  }
}

interface ChainConfigToken {
  address: `0x${string}`;
  chain_id: number;
  decimals: number;
  payment_protocol: string;
  symbol: string;
}

interface ChainConfigNetwork {
  chain_id: number;
  name: string;
  display_name: string;
}

const TESTNET_RPCS: Record<number, string> = {
  133: "https://testnet.hsk.xyz",
  11155111: "https://ethereum-sepolia-rpc.publicnode.com",
  84532: "https://sepolia.base.org",
  421614: "https://sepolia-rollup.arbitrum.io/rpc",
};

const ERC20_BALANCE_ABI = [
  {
    type: "function",
    name: "balanceOf",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
  },
] as const;

async function selectBestEip3009Token(
  tokens: ChainConfigToken[],
  payer: `0x${string}`,
  requiredUsdc: number
): Promise<ChainConfigToken | undefined> {
  const candidates = tokens.filter(
    (t) => t.payment_protocol === "eip3009" && t.symbol === "USDC" && TESTNET_RPCS[t.chain_id]
  );
  if (candidates.length === 0) {
    return tokens.find((t) => t.payment_protocol === "eip3009");
  }

  const minRaw = parseUnits(requiredUsdc.toFixed(6), 6);
  const checks = await Promise.all(
    candidates.map(async (token) => {
      try {
        const client = createPublicClient({
          transport: http(TESTNET_RPCS[token.chain_id], { timeout: 3500 }),
        });
        const bal = await client.readContract({
          address: token.address,
          abi: ERC20_BALANCE_ABI,
          functionName: "balanceOf",
          args: [payer],
        });
        return { token, bal };
      } catch {
        return { token, bal: BigInt(0) };
      }
    })
  );

  // Prefer funded token (preferring HashKey Testnet 133 or Sepolia 11155111 if both funded)
  const funded = checks.find((c) => c.bal >= minRaw) ?? checks.find((c) => c.bal > BigInt(0));
  if (funded) return funded.token;

  return candidates.find((t) => t.chain_id === 133) ?? candidates[0];
}

export async function executeHspSettlement(params: {
  batchId: string;
  sellerAddress: `0x${string}`;
  netAmountUsdc: number;
  acceptedCount: number;
}): Promise<HspSettlementResult> {
  const { account } = getAgentSigner();
  const fallbackEip3009 = await signFallbackEip3009({
    seller: params.sellerAddress,
    amountUsdc: params.netAmountUsdc,
  });
  const fallbackFlowId = `hsp_qa_${fallbackEip3009.nonce.slice(2, 10)}`;

  let submission: Pick<HspSettlementResult, "flowId" | "receiptUrl" | "eip3009"> | undefined;
  try {
    const session = new HspMcpSession();
    const init = await session.initialize();
    if (!init.ok) {
      return {
        status: init.status === 403 ? "ip_allowlist_pending" : "unavailable",
        httpStatus: init.status,
        flowId: fallbackFlowId,
        message: init.error,
        eip3009: fallbackEip3009,
      };
    }

    // 1. get_chain_config
    const cfg = await session.callTool("get_chain_config", {}, 2);
    if (!cfg.ok) {
      return {
        status: cfg.status === 403 ? "ip_allowlist_pending" : "unavailable",
        httpStatus: cfg.status,
        flowId: fallbackFlowId,
        message: cfg.error,
        eip3009: fallbackEip3009,
      };
    }

    const networks = (cfg.data.networks as ChainConfigNetwork[] | undefined) ?? [];
    const tokens = (cfg.data.tokens as ChainConfigToken[] | undefined) ?? [];
    const selectedToken = await selectBestEip3009Token(tokens, account.address, params.netAmountUsdc);
    const selectedNetwork = selectedToken
      ? networks.find((n) => n.chain_id === selectedToken.chain_id)
      : undefined;

    if (!selectedToken || !selectedNetwork) {
      return {
        status: "unavailable",
        flowId: fallbackFlowId,
        message: "No EIP-3009 token available in HSP get_chain_config.",
        eip3009: fallbackEip3009,
      };
    }

    // 2. create_order
    const uniqueSuffix = randomUUID().replace(/-/g, "").slice(0, 8);
    const orderId = `${params.batchId}-${uniqueSuffix}`;
    const paymentRequestId = `pay-${params.batchId}-${uniqueSuffix}`;
    const expiry = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const amountStr = params.netAmountUsdc.toFixed(2);

    const created = await session.callTool(
      "create_order",
      {
        merchant_name: MERCHANT_NAME,
        pay_to: params.sellerAddress,
        cart_mandate: {
          contents: {
            id: orderId,
            user_cart_confirmation_required: true,
            cart_expiry: expiry,
            payment_request: {
              method_data: [
                {
                  supported_methods: "https://www.x402.org/",
                  data: {
                    x402Version: 2,
                    network: selectedNetwork.name,
                    chain_id: selectedToken.chain_id,
                    contract_address: selectedToken.address,
                    pay_to: params.sellerAddress,
                    coin: selectedToken.symbol,
                  },
                },
              ],
              details: {
                id: paymentRequestId,
                display_items: [
                  {
                    label: `${params.acceptedCount} verified A2A calls (${params.batchId})`,
                    amount: { currency: "USD", value: amountStr },
                  },
                ],
                total: {
                  label: "Total",
                  amount: { currency: "USD", value: amountStr },
                },
              },
            },
          },
        },
      },
      3
    );

    if (!created.ok) {
      return {
        status: created.status === 403 ? "ip_allowlist_pending" : "unavailable",
        httpStatus: created.status,
        flowId: fallbackFlowId,
        message: created.error,
        eip3009: fallbackEip3009,
      };
    }

    const flowId =
      typeof created.data.flow_id === "string" ? created.data.flow_id : fallbackFlowId;
    const paymentUrl =
      typeof created.data.payment_url === "string" ? created.data.payment_url : undefined;

    // 3. prepare_payment
    const prepared = await session.callTool(
      "prepare_payment",
      {
        flow_id: flowId,
        payer: account.address,
        protocol: "eip3009",
      },
      4
    );

    if (!prepared.ok) {
      return {
        status: prepared.status === 403 ? "ip_allowlist_pending" : "unavailable",
        httpStatus: prepared.status,
        flowId,
        receiptUrl: paymentUrl,
        message: `Order ${flowId} created; prepare_payment failed: ${prepared.error}`,
        eip3009: fallbackEip3009,
      };
    }

    const eip712 = prepared.data.eip712 as {
      domain: Record<string, unknown>;
      types: Record<string, Array<{ name: string; type: string }>>;
      primaryType: string;
      message: Record<string, unknown>;
    };
    const cartHash = String(prepared.data.cart_hash ?? "");
    const paymentPayload = prepared.data.payment_payload as Record<string, unknown>;
    const paymentMandateContents = prepared.data.payment_mandate_contents as Record<string, unknown>;

    // 4. Sign EIP-712 TransferWithAuthorization returned by prepare_payment
    const typedTypes = { ...eip712.types };
    delete typedTypes.EIP712Domain;

    const signature = await account.signTypedData({
      domain: eip712.domain as {
        name?: string;
        version?: string;
        chainId?: number;
        verifyingContract?: `0x${string}`;
      },
      types: typedTypes,
      primaryType: eip712.primaryType,
      message: eip712.message,
    });

    const msg = eip712.message as Record<string, unknown>;
    const signedEip3009: Eip3009Authorization = {
      from: String(msg.from ?? account.address) as `0x${string}`,
      to: String(msg.to ?? params.sellerAddress) as `0x${string}`,
      value: String(msg.value ?? fallbackEip3009.value),
      validAfter: String(msg.validAfter ?? "0"),
      validBefore: String(msg.validBefore ?? "0"),
      nonce: String(msg.nonce ?? fallbackEip3009.nonce) as `0x${string}`,
      signature,
      chainId: Number(eip712.domain.chainId ?? selectedToken.chain_id),
      verifyingContract: String(
        eip712.domain.verifyingContract ?? selectedToken.address
      ) as `0x${string}`,
    };

    // 5. finalize_payment
    const finalized = await session.callTool(
      "finalize_payment",
      {
        signature,
        payment_payload: paymentPayload,
        payment_mandate_contents: paymentMandateContents,
        cart_hash: cartHash,
      },
      5
    );

    if (!finalized.ok) {
      return {
        status: finalized.status === 403 ? "ip_allowlist_pending" : "unavailable",
        httpStatus: finalized.status,
        flowId,
        receiptUrl: paymentUrl,
        message: `EIP-3009 signed for ${flowId}; finalize_payment failed: ${finalized.error}`,
        eip3009: signedEip3009,
      };
    }

    const paymentMandateJson =
      typeof finalized.data.payment_mandate_json === "string"
        ? finalized.data.payment_mandate_json
        : JSON.stringify({ payment_mandate: finalized.data.payment_mandate ?? finalized.data });

    // 6. submit_payment
    submission = { flowId, receiptUrl: paymentUrl, eip3009: signedEip3009 };
    const submitted = await session.callTool(
      "submit_payment",
      {
        payment_mandate_json: paymentMandateJson,
      },
      6
    );

    // 7. query_payment
    const queried = await session.callTool(
      "query_payment",
      {
        flow_id: flowId,
        expected_merchant_name: MERCHANT_NAME,
      },
      7
    );

    const queryStatus = queried.ok ? String(queried.data.status ?? "").trim().toLowerCase() : "";
    const confirmed = ["payment-safe", "payment-finalized", "finalized"].includes(queryStatus);

    if (!confirmed) {
      const blocked = (!submitted.ok && submitted.status === 403) || (!queried.ok && queried.status === 403);
      return {
        status: "pending_confirmation",
        httpStatus: blocked ? 403 : undefined,
        flowId,
        receiptUrl: paymentUrl,
        message: blocked
          ? "HSP QA returned HTTP 403 during submission or status verification. Confirm the original order before retrying."
          : "HSP QA has not confirmed this payment. Confirm the original order before retrying.",
        eip3009: signedEip3009,
      };
    }

    return {
      status: "settled",
      httpStatus: 200,
      flowId,
      receiptUrl: paymentUrl,
      message: `Settled ${amountStr} USDC via HSP QA MCP (${flowId}, status: ${queryStatus}).`,
      eip3009: signedEip3009,
    };
  } catch (err) {
    if (submission) {
      return {
        ...submission,
        status: "pending_confirmation",
        message: "HSP QA did not confirm this submission. Confirm the original order before retrying.",
      };
    }
    return {
      status: "unavailable",
      flowId: fallbackFlowId,
      message: err instanceof Error ? err.message : "HSP QA MCP settlement failed",
      eip3009: fallbackEip3009,
    };
  }
}
