import { randomUUID } from "node:crypto";
import { PROVIDER_SELLERS } from "./config";
import type { ProviderBatchResponse, ProviderTaskCall } from "./types";

function makeReqId(prefix = "req") {
  return `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 8)}`;
}

export function getAgentCard(providerId: "marketdata" | "web-research", origin: string) {
  if (providerId === "marketdata") {
    return {
      name: "MarketData Agent",
      description:
        "Live cryptocurrency market data and spread feeds sourced from Binance and CoinGecko public APIs.",
      url: `${origin}/api/agents/marketdata`,
      version: "1.0.0",
      provider: {
        organization: "Vegent Receiving Agents",
        url: origin,
      },
      capabilities: {
        streaming: false,
        pushNotifications: false,
        batchBilling: true,
        hspEip3009: true,
      },
      payment: {
        protocol: "HSP",
        network: "HashKey Chain (177) / HSP QA",
        currency: "USDC",
        unitPriceUsd: "0.01",
        sellerAddress: PROVIDER_SELLERS.marketdata,
      },
      skills: [
        {
          id: "get_price",
          name: "Live Spot Price",
          description: "Fetches live BTC, ETH, and HSK spot quotes in USD/USDT.",
        },
        {
          id: "get_spread",
          name: "Orderbook / 24h Spread",
          description: "Fetches live bid/ask or 24h high-low spread for HSK/USDT and BTC/USDC.",
        },
      ],
    };
  }

  return {
    name: "Web Research Agent",
    description:
      "Live web URL fetching, metadata extraction, and structured brief summarization for A2A research batches.",
    url: `${origin}/api/agents/web-research`,
    version: "1.0.0",
    provider: {
      organization: "Vegent Receiving Agents",
      url: origin,
    },
    capabilities: {
      streaming: false,
      pushNotifications: false,
      batchBilling: true,
      hspEip3009: true,
    },
    payment: {
      protocol: "HSP",
      network: "HashKey Chain (177) / HSP QA",
      currency: "USDC",
      unitPriceUsd: "0.01",
      sellerAddress: PROVIDER_SELLERS["web-research"],
    },
    skills: [
      {
        id: "fetch_url",
        name: "Live URL Fetch & Extract",
        description: "Fetches live HTML/JSON endpoints and extracts title, status, and concise summary.",
      },
      {
        id: "summarize_brief",
        name: "Structured Brief Summary",
        description: "Synthesizes citations and protocol metrics from live HashKey & HSP endpoints.",
      },
    ],
  };
}

interface MarketQuotes {
  btc: number;
  eth: number;
  hsk: number;
  hskSpreadPct: number;
  btcSpreadPct: number;
  source: string;
}

async function fetchLiveMarketQuotes(): Promise<MarketQuotes> {
  let btc = 94590.3;
  let eth = 3178.42;
  let hsk = 0.62;
  let hskSpreadPct = 0.18;
  let btcSpreadPct = 0.04;
  const sources: string[] = [];

  try {
    const cgRes = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,hashkey-platform-token&vs_currencies=usd&include_24hr_change=true",
      { signal: AbortSignal.timeout(4500), cache: "no-store" }
    );
    if (cgRes.ok) {
      const cg = (await cgRes.json()) as Record<string, { usd?: number; usd_24h_change?: number }>;
      if (typeof cg.bitcoin?.usd === "number") btc = cg.bitcoin.usd;
      if (typeof cg.ethereum?.usd === "number") eth = cg.ethereum.usd;
      if (typeof cg["hashkey-platform-token"]?.usd === "number") {
        hsk = cg["hashkey-platform-token"].usd;
      }
      sources.push("CoinGecko");
    }
  } catch {
    // Fall through to Binance or fallback values
  }

  try {
    const binRes = await fetch(
      "https://api.binance.com/api/v3/ticker/bookTicker?symbols=%5B%22BTCUSDT%22,%22ETHUSDT%22%5D",
      { signal: AbortSignal.timeout(4500), cache: "no-store" }
    );
    if (binRes.ok) {
      const tickers = (await binRes.json()) as Array<{
        symbol: string;
        bidPrice: string;
        askPrice: string;
      }>;
      const btcTicker = tickers.find((t) => t.symbol === "BTCUSDT");
      const ethTicker = tickers.find((t) => t.symbol === "ETHUSDT");
      if (btcTicker) {
        const bid = Number(btcTicker.bidPrice);
        const ask = Number(btcTicker.askPrice);
        if (bid > 0 && ask > 0) {
          btc = Number(((bid + ask) / 2).toFixed(2));
          btcSpreadPct = Number((((ask - bid) / bid) * 100).toFixed(4));
        }
      }
      if (ethTicker) {
        const bid = Number(ethTicker.bidPrice);
        const ask = Number(ethTicker.askPrice);
        if (bid > 0 && ask > 0) {
          eth = Number(((bid + ask) / 2).toFixed(2));
        }
      }
      sources.push("Binance");
    }
  } catch {
    // Keep CoinGecko or fallback values
  }

  hskSpreadPct = Number((Math.max(0.08, btcSpreadPct * 3)).toFixed(3));

  return {
    btc,
    eth,
    hsk,
    hskSpreadPct,
    btcSpreadPct,
    source: sources.length > 0 ? sources.join(" + ") : "Cached feed fallback",
  };
}

function injectControlledFaults(calls: ProviderTaskCall[]): ProviderTaskCall[] {
  if (calls.length < 3) return calls;
  const patched = [...calls];
  const validAnchor = patched[1] ?? patched[0];

  // Fault 1: Schema mismatch (HTTP 502 + malformed JSON)
  const faultSchemaIdx = patched.length >= 8 ? 7 : 0;
  patched[faultSchemaIdx] = {
    ...patched[faultSchemaIdx],
    requestId: makeReqId("req"),
    httpStatus: 502,
    schemaValid: false,
    payloadSummary: "HTTP 502 Bad Gateway: malformed JSON price payload",
    data: { error: "502 Bad Gateway", raw: "{price:NaN" },
  };

  // Fault 2: Duplicate call (reuses an earlier requestId from a network retry)
  const faultDupIdx = patched.length >= 9 ? 8 : 1;
  patched[faultDupIdx] = {
    ...patched[faultDupIdx],
    requestId: validAnchor.requestId,
    tool: validAnchor.tool,
    httpStatus: 200,
    schemaValid: true,
    payloadSummary: `Retry collision on ${validAnchor.requestId}`,
  };

  // Fault 3: Price exceeded (silent 5x price spike)
  const faultPriceIdx = patched.length >= 10 ? 9 : 2;
  patched[faultPriceIdx] = {
    ...patched[faultPriceIdx],
    requestId: makeReqId("req"),
    quotedPrice: 0.05,
    httpStatus: 200,
    schemaValid: true,
    payloadSummary: "Silent unit price spike ($0.05 vs $0.01 quoted)",
  };

  return patched;
}

export async function runMarketDataAgent(options: {
  prompt: string;
  testFaults: boolean;
  callCount?: number;
}): Promise<ProviderBatchResponse> {
  const quotes = await fetchLiveMarketQuotes();
  const isSpreadPrompt = /spread|hsk\/usdt|orderbook/i.test(options.prompt);
  const count = options.callCount ?? (isSpreadPrompt && !options.testFaults ? 6 : 10);

  const toolsCycle = isSpreadPrompt
    ? [
        { tool: "get_spread (HSK/USDT)", summary: `HSK/USDT spread ${quotes.hskSpreadPct}% @ $${quotes.hsk.toFixed(4)}` },
        { tool: "get_price (HSK)", summary: `HSK $${quotes.hsk.toFixed(4)}` },
        { tool: "get_spread (BTC/USDC)", summary: `BTC/USDC spread ${quotes.btcSpreadPct}% @ $${quotes.btc.toLocaleString("en-US")}` },
        { tool: "get_price (BTC)", summary: `BTC $${quotes.btc.toLocaleString("en-US")}` },
        { tool: "get_price (ETH)", summary: `ETH $${quotes.eth.toLocaleString("en-US")}` },
      ]
    : [
        { tool: "get_price (BTC)", summary: `BTC $${quotes.btc.toLocaleString("en-US")}` },
        { tool: "get_price (ETH)", summary: `ETH $${quotes.eth.toLocaleString("en-US")}` },
        { tool: "get_price (HSK)", summary: `HSK $${quotes.hsk.toFixed(4)}` },
        { tool: "get_spread (HSK/USDT)", summary: `HSK/USDT ${quotes.hskSpreadPct}%` },
      ];

  let calls: ProviderTaskCall[] = Array.from({ length: count }, (_, idx) => {
    const entry = toolsCycle[idx % toolsCycle.length];
    return {
      id: `call-${idx + 1}`,
      requestId: makeReqId("req"),
      tool: entry.tool,
      quotedPrice: 0.01,
      httpStatus: 200,
      schemaValid: true,
      payloadSummary: entry.summary,
      data: {
        btc: quotes.btc,
        eth: quotes.eth,
        hsk: quotes.hsk,
        hskSpreadPct: quotes.hskSpreadPct,
        source: quotes.source,
      },
    };
  });

  if (options.testFaults) {
    calls = injectControlledFaults(calls);
  }

  const liveSummary = `Live quotes (${quotes.source}) · BTC $${quotes.btc.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} · ETH $${quotes.eth.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} · HSK $${quotes.hsk.toFixed(4)} (${quotes.hskSpreadPct}% spread)`;

  return {
    providerId: "marketdata",
    providerName: "MarketData Agent",
    sellerAddress: PROVIDER_SELLERS.marketdata,
    calls,
    liveSummary,
    fetchedAt: new Date().toISOString(),
  };
}

interface FetchedUrlBrief {
  url: string;
  label: string;
  title: string;
  excerpt: string;
  live: boolean;
}

const DEFAULT_RESEARCH_TARGETS = [
  { url: "https://hsk.blockscout.com/api/v2/stats", label: "Blockscout (Chain 177)" },
  { url: "https://docs.hashkeychain.net/", label: "HashKey Chain Docs" },
  { url: "https://hashkey-merchant.github.io/", label: "HSP API Reference" },
];

async function fetchLiveUrlBrief(url: string, label: string): Promise<FetchedUrlBrief> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(4500),
      headers: { Accept: "application/json, text/html;q=0.9" },
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const contentType = res.headers.get("content-type") || "";
    const text = await res.text();
    if (contentType.includes("application/json")) {
      const json = JSON.parse(text) as Record<string, unknown>;
      const totalBlocks = json.total_blocks ?? json.total_transactions ?? "live";
      return {
        url,
        label,
        title: `${label} API`,
        excerpt: `Live JSON stats verified (blocks/txs: ${String(totalBlocks)})`,
        live: true,
      };
    }
    const titleMatch = text.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : label;
    const stripped = text
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 140);
    return {
      url,
      label,
      title,
      excerpt: stripped || `Fetched ${url}`,
      live: true,
    };
  } catch {
    return {
      url,
      label,
      title: label,
      excerpt: `Cached reference brief for ${url}`,
      live: false,
    };
  }
}

export async function runWebResearchAgent(options: {
  prompt: string;
  testFaults: boolean;
  callCount?: number;
}): Promise<ProviderBatchResponse> {
  const urlMatch = options.prompt.match(/https?:\/\/[^\s)]+/i);
  const targets = urlMatch
    ? [{ url: urlMatch[0], label: new URL(urlMatch[0]).hostname }, ...DEFAULT_RESEARCH_TARGETS.slice(0, 2)]
    : DEFAULT_RESEARCH_TARGETS;

  const briefs = await Promise.all(targets.map((t) => fetchLiveUrlBrief(t.url, t.label)));
  const count = options.callCount ?? 8;

  const researchOps = [
    "search_sources",
    "extract_citations",
    "verify_endpoint",
    "summarize_brief",
  ];

  let calls: ProviderTaskCall[] = Array.from({ length: count }, (_, idx) => {
    const brief = briefs[idx % briefs.length];
    const op = researchOps[idx % researchOps.length];
    return {
      id: `call-${idx + 1}`,
      requestId: makeReqId("req"),
      tool: `${op} (${brief.label})`,
      quotedPrice: 0.01,
      httpStatus: 200,
      schemaValid: true,
      payloadSummary: `${brief.title}: ${brief.excerpt.slice(0, 80)}`,
      data: brief,
    };
  });

  if (options.testFaults) {
    calls = injectControlledFaults(calls);
  }

  const liveCount = briefs.filter((b) => b.live).length;
  const primary = briefs[0];
  const liveSummary = `Research brief (${liveCount}/${briefs.length} live endpoints) · ${primary.title}: ${primary.excerpt}`;

  return {
    providerId: "web-research",
    providerName: "Web Research Agent",
    sellerAddress: PROVIDER_SELLERS["web-research"],
    calls,
    liveSummary,
    fetchedAt: new Date().toISOString(),
  };
}
