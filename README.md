# vegent

Catch bad charges before your agent pays.

Vegent is an A2A Payment Agent frontend built with Next.js (App Router), React, and Tailwind CSS. It audits receiving agent batch bills deterministically before settling valid calls in one HSP transaction and anchoring proofs on HSK Chain Mainnet (Chain ID 177).

## Routes

- `/` — Vegent landing page with 3D WebGL cobalt backdrop, interactive charge inspection, and live guardrail simulator
- `/agent` — Payment Agent wallet, guardrails, and A2A chat workspace
- `/batch` — Batch audit overview, provider agents, and settlement history
- `/batch/[id]` — Individual batch receipts and deterministic verdict audit
- `/settings` — Network environment, agent wallet, and dashboard preferences

## Local Development

```bash
npm install
npm run dev
```

## Production Build & Vercel Deployment

This repository root is ready for direct Vercel deployment with default Next.js settings (`npm run build`). Optional environment variables are documented in `.env.example`.

```bash
npm run typecheck
npm run build
```
