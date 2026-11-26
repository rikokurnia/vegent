import { NextResponse } from "next/server";
import { defaultPolicy, moneyFormat, type Policy, type Provider } from "@/app/(dashboard)/agent/agent-data";
import { handleAgentChatTurn } from "@/lib/vegent/orchestrator";
import { getWalletState } from "@/lib/vegent/store";

export const dynamic = "force-dynamic";

function sanitizePolicy(raw: unknown): Policy {
  if (!raw || typeof raw !== "object") return defaultPolicy;
  const input = raw as Partial<Policy>;
  return {
    maxUnitPrice:
      typeof input.maxUnitPrice === "string" && moneyFormat.test(input.maxUnitPrice)
        ? input.maxUnitPrice
        : defaultPolicy.maxUnitPrice,
    maxUnitPriceEnabled: input.maxUnitPriceEnabled !== false,
    strictSchema: input.strictSchema !== false,
    deduplicate: input.deduplicate !== false,
    autoSettleLimit:
      typeof input.autoSettleLimit === "string" && moneyFormat.test(input.autoSettleLimit)
        ? input.autoSettleLimit
        : defaultPolicy.autoSettleLimit,
    autoSettleEnabled: input.autoSettleEnabled !== false,
  };
}

export async function GET() {
  const wallet = await getWalletState();
  return NextResponse.json(wallet);
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      message?: unknown;
      provider?: unknown;
      testFaults?: unknown;
      policy?: unknown;
    };

    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 });
    }

    const provider: Provider =
      body.provider === "web-research" ? "web-research" : "marketdata";
    const testFaults = Boolean(body.testFaults);
    const policy = sanitizePolicy(body.policy);

    const reply = await handleAgentChatTurn({
      message,
      provider,
      testFaults,
      policy,
    });

    return NextResponse.json(reply);
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Agent request failed.",
      },
      { status: 500 }
    );
  }
}
