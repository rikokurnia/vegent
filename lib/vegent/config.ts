import { defineChain, keccak256, toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

export const HSK_MAINNET_CHAIN_ID = 177;
export const HSK_MAINNET_RPC = process.env.HSK_MAINNET_RPC?.trim() || "https://mainnet.hsk.xyz";
export const HSK_BLOCKSCOUT_URL = "https://hsk.blockscout.com";
export const HSP_MCP_URL = process.env.HSP_MCP_URL?.trim() || "https://mcp-qa.hashkeymerchant.com/";

// Standard HSK Chain Mainnet USDC.e / QA token placeholder for EIP-3009 domain separator
export const DEFAULT_USDC_TOKEN_ADDRESS =
  (process.env.VEGENT_USDC_ADDRESS?.trim() as `0x${string}` | undefined) ||
  "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

export const hskMainnet = defineChain({
  id: HSK_MAINNET_CHAIN_ID,
  name: "HashKey Chain",
  nativeCurrency: { name: "HSK", symbol: "HSK", decimals: 18 },
  rpcUrls: {
    default: { http: [HSK_MAINNET_RPC] },
  },
  blockExplorers: {
    default: { name: "Blockscout", url: HSK_BLOCKSCOUT_URL },
  },
});

export const PROVIDER_SELLERS: Record<"marketdata" | "web-research", `0x${string}`> = {
  marketdata: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
  "web-research": "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
};

function resolveAgentPrivateKey(): { key: `0x${string}`; isConfigured: boolean } {
  const raw = process.env.VEGENT_AGENT_PRIVATE_KEY?.trim();
  if (raw && /^0x[0-9a-fA-F]{64}$/.test(raw)) {
    return { key: raw as `0x${string}`, isConfigured: true };
  }
  // Deterministic non-production demo signer so zero-wallet EIP-3009 signing works out of the box
  return {
    key: keccak256(toHex("vegent-demo-payment-agent-signer-v1")),
    isConfigured: false,
  };
}

export function getAgentSigner() {
  const { key, isConfigured } = resolveAgentPrivateKey();
  const account = privateKeyToAccount(key);
  const envAddress = process.env.VEGENT_AGENT_WALLET_ADDRESS?.trim();
  const displayAddress =
    envAddress && /^0x[\da-f]{40}$/i.test(envAddress)
      ? (envAddress as `0x${string}`)
      : account.address;

  return {
    account,
    displayAddress,
    hasConfiguredPrivateKey: isConfigured,
  };
}

export function getLedgerContractAddress(): `0x${string}` | undefined {
  const addr = process.env.VEGENT_BATCH_LEDGER_ADDRESS?.trim();
  if (addr && /^0x[0-9a-fA-F]{40}$/.test(addr)) {
    return addr as `0x${string}`;
  }
  return undefined;
}
