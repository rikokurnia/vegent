<p align="center">
  <img src="public/vegent/vegent-logo.png" alt="Vegent logo" width="120">
</p>

# Vegent

**Catch bad charges before your agent pays.**

Vegent is a payment agent for teams that buy work from other agents. It checks the provider’s bill call by call, removes invalid charges, and sends only the approved amount to settlement. The operator gets an itemized explanation of what was billed, what was blocked, and what actually cleared.

**Live App:** [https://vegent.vercel.app](https://vegent.vercel.app)

[Judge walkthrough](#judge-walkthrough) · [Track alignment](#track-alignment) · [Settlement evidence](#settlement-evidence) · [Run locally](#run-locally)

![Vegent’s audit gate turns a batch of receipts into one approved payment](public/vegent/titanium-audit-gate.png)

## Project overview

### The problem

An agent can hire a data provider ten times in a single prompt. Paying for every call adds overhead. Paying the full batch without checking it can turn a network retry, a malformed response, or a surprise price increase into a real charge.

### Our approach

Vegent puts a policy check between delivery and payment. The provider returns an itemized bill. Vegent audits the calls against operator-defined guardrails, holds questionable batches for review, and sends the net payable amount through one HSP payment flow. A separate HashKey Chain ledger can record the batch hash and audit totals for later verification.

**Why it matters:** buyers can delegate repetitive work with spending limits and a clear review path. Providers can bundle valid calls into one payment flow. Operators can reconcile a charge against the exact request, price, and verdict that produced it.

## Experience

| Step | What Vegent does |
| --- | --- |
| Delegate | Routes a chat request to MarketData Agent or Web Research Agent. MarketData requests public quotes and spreads from Binance and CoinGecko. Web Research fetches source metadata and builds a structured brief. |
| Audit | Checks response status and schema, repeated request IDs, and quoted unit price. Each receipt shows its verdict and rejection reason. |
| Decide | Applies the auto-settle limit and holds a batch if more than 20% of its calls are rejected. A batch with no valid calls has nothing to pay. |
| Settle | Sends the accepted total through HSP QA using an EIP-3009 authorization. The configured agent wallet signs on the server. |
| Reconcile | Keeps the HSP payment reference and the HSK ledger record separate so reviewers can check each independently. |

Defaults are **$0.01 max unit price**, **strict schema checks on**, **retry deduplication on**, and a **$1.00 auto-settle limit**. Model-assisted routing can choose what work to request. [The audit code](lib/vegent/auditor.ts) decides which calls pass and whether the chat flow can auto-settle.

## Track alignment

Built for **Track 2 — Agent Payments & A2A Settlement** at [HashKey Chain Seoul](https://dorahacks.io/hackathon/hskchainseoul/detail).

| Track focus | Vegent implementation and evidence |
| --- | --- |
| Agent-to-agent work | Two receiving agents expose machine-readable agent cards and return itemized task bills. [Provider implementation](lib/vegent/providers.ts) |
| Batch settlement | Accepted calls are totaled into one HSP QA order with an EIP-3009 payment mandate. [HSP client](lib/vegent/hsp-client.ts) |
| Operator control | Deterministic policy removes invalid charges and pauses batches above the rejection threshold. [Auditor](lib/vegent/auditor.ts) · [Orchestrator](lib/vegent/orchestrator.ts) |
| Verifiable records | The Solidity ledger emits `BatchSettled` and reverts duplicate writes for the same batch hash. This protects the ledger record. HSP payment finality is checked separately. [Ledger](contracts/src/VegentBatchLedger.sol) · [Contract tests](contracts/test/VegentBatchLedger.t.sol) |

## Judge walkthrough

1. **Start with the sample.** Open [the settlement preview](http://localhost:3000/agent?preview=settlement), then choose **View batch** and select **Rejected 3**. The sample bill shows **0.14 USDC billed**, **0.07 USDC blocked**, and **0.07 USDC net payable**. Seven calls pass and three fail: a schema mismatch, a duplicate, and a price violation. The preview does not submit a payment.
2. **Try the decision path.** In **Agent**, keep the default guardrails, turn on **Test Faults**, and choose **Pull 10 live price feeds**. On a working provider connection, the injected faults exercise the hold path. Open the batch from chat to see the call receipts and hold reason.
3. **Inspect live evidence separately.** In an authorized, funded QA environment, turn **Test Faults** off and request a small clean batch. Inspect the HSP flow status and, if a ledger write was confirmed, the HSK transaction receipt. A signer or RPC connection alone does not establish settlement.

## Settlement evidence

| Record | What to verify |
| --- | --- |
| Call receipts | Request IDs, quoted prices, verdicts, and rejection reasons in **Batch Details**. Seeded history and the settlement preview are demonstration data. |
| HSP payment | A final payment status for the actual flow ID in HSP QA. A signed mandate, submitted order, or UI label is insufficient. |
| HSK ledger | A successful transaction on [HSK Blockscout](https://hsk.blockscout.com/) for **HashKey Chain Mainnet, chain ID 177**, with a `BatchSettled` event matching the batch hash. An RPC connection or computed hash is insufficient. |

### On-chain receipts and HSP references

| Proof item | Reference & link |
| --- | --- |
| Live App | [https://vegent.vercel.app](https://vegent.vercel.app) |
| HSK Mainnet Contract (`VegentBatchLedger`, Chain ID 177) | [`0x754105D9F110C0C75e8e3A8eaE37883282BC693E`](https://hsk.blockscout.com/address/0x754105D9F110C0C75e8e3A8eaE37883282BC693E) (Verified on Blockscout) |
| Contract Deploy Tx (Chain ID 177) | [`0x6236f2041379e20b5fb823a0ed1b9b6fe9e996a7021f5df9fa7d4cdf16f3296d`](https://hsk.blockscout.com/tx/0x6236f2041379e20b5fb823a0ed1b9b6fe9e996a7021f5df9fa7d4cdf16f3296d) |
| HSP QA order (`marketdata-batch-039`) | [`938671c1-cd8a-4a2f-9117-521bf47ab595`](https://merchant-qa.hashkeymerchant.com/checkout/938671c1-cd8a-4a2f-9117-521bf47ab595) |
| Sepolia transfer (`marketdata-batch-039`) | [`0x22d0d21f359c978009e6fe42ad74da7ab836f9093d70ecbdac0b4b5a683f6620`](https://sepolia.etherscan.io/tx/0x22d0d21f359c978009e6fe42ad74da7ab836f9093d70ecbdac0b4b5a683f6620) |
| HSK Mainnet ledger record (`marketdata-batch-039`) | [`0x0649e672577ebfdbccb6e293cd2222d8e7b25350e73b27a401eda2060be8e539`](https://hsk.blockscout.com/tx/0x0649e672577ebfdbccb6e293cd2222d8e7b25350e73b27a401eda2060be8e539) |

The Sepolia receipt succeeded and its payer and recipient match the HSK ledger event. The transfer is **0.100031 USDC**, while the HSK ledger records **0.100000 USDC**. The saved HSP gateway status was `payment-submitted`. Payment confirmation and the explanation for the amount difference remain open.

## Technical architecture

```mermaid
flowchart LR
    A[Operator and Agent chat] --> B[Vegent routes the task]
    B --> C[Receiving agent returns work and bill]
    C --> D[Deterministic receipt audit]
    D -->|Hold| E[Operator reviews batch]
    D -->|Eligible| F[HSP QA payment flow]
    F --> G[HSK ledger recording step]
    F --> H[Batch detail and payment reference]
    G --> H
```

| Layer | Role |
| --- | --- |
| Next.js, React, TypeScript, Tailwind | Agent chat, policy editor, batch receipts, history, and settings. |
| [Route handlers](app/api) and [Vegent services](lib/vegent) | Provider calls, chat routing, receipt audit, and a local JSON store for demo state. |
| [HSP QA](https://hashkey-merchant.github.io/#/) and viem | Payment authorization, gateway submission and status queries, and HSK RPC reads and writes. |
| Solidity and Foundry | Batch-proof storage, `BatchSettled` events, and duplicate-write rejection. |

## Run locally

Use Node.js 22 or newer and npm. The read-only walkthrough needs no wallet extension, private key, or contract deployment.

```bash
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). See [`.env.example`](.env.example) for optional server configuration.

| Configuration | Purpose |
| --- | --- |
| `VEGENT_AGENT_API` | Agent API endpoint. Defaults to the app’s `/api/agent`. |
| `HSP_MCP_URL` | HSP QA gateway. Live QA access may require IP allowlisting. Use the configured test token and a funded QA wallet. |
| `HSK_MAINNET_RPC`, `VEGENT_BATCH_LEDGER_ADDRESS` | Mainnet RPC and deployed ledger address for recording proofs. A configured signer needs HSK for gas. |
| `VEGENT_AGENT_PRIVATE_KEY` | Server-only signer for payment mandates and ledger writes. Keep it in a local ignored environment file or deployment secret store. |
| `VEGENT_AGENT_WALLET_ADDRESS` | Optional public address displayed in Settings. |
| `GEMINI_API_KEY`, `DEEPSEEK_API_KEY` | Optional server-only model credentials for intent routing. |

Keep local environment files and signing credentials out of Git. Keep private values out of browser-visible variables, screenshots, and demo recordings.

## Testing & verification

```bash
npm run typecheck
npm run build
(cd contracts && forge test --offline)
```

TypeScript checks and all 10 Foundry tests passed for this README update, including 256 fuzz runs for duplicate-close protection. These checks do not send payments or deploy contracts. Use only an authorized QA environment for payment testing and ledger writes.

## MVP boundaries & potential

- **Today:** Vegent demonstrates the audit and settlement workflow with two built-in providers, a local demo store, seeded history, and gateway and ledger integrations. Provider data can fall back to sample values when upstream feeds are unavailable.
- **Before production:** Require verified gateway finality, authenticated operator approval, and durable settlement state with recovery for partially completed batches. Live mode off replays existing receipts without submitting payment. Vercel loads the committed seed and stores runtime changes in `/tmp`, which is instance-local and can reset. When a server record is unavailable, Agent chat links can still open a read-only copy of the audit receipts in the same tab. Use shared storage and authenticated payment controls before enabling a funded production signer.
- **Next:** Let external providers submit standardized receipts, notify operators when spend is held, and give finance teams a reconciliation export backed by verified payment and chain records. This could extend the same policy to recurring purchases of research, inference, or other metered agent work.
