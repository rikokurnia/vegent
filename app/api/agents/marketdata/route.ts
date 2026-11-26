import { NextResponse } from "next/server";
import { runMarketDataAgent } from "@/lib/vegent/providers";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    prompt?: string;
    testFaults?: boolean;
    callCount?: number;
  };
  const result = await runMarketDataAgent({
    prompt: typeof body.prompt === "string" ? body.prompt : "Pull live prices",
    testFaults: Boolean(body.testFaults),
    callCount: typeof body.callCount === "number" ? body.callCount : undefined,
  });
  return NextResponse.json(result);
}
