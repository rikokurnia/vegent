import { NextResponse } from "next/server";
import { runWebResearchAgent } from "@/lib/vegent/providers";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    prompt?: string;
    testFaults?: boolean;
    callCount?: number;
  };
  const result = await runWebResearchAgent({
    prompt: typeof body.prompt === "string" ? body.prompt : "Research HashKey Chain",
    testFaults: Boolean(body.testFaults),
    callCount: typeof body.callCount === "number" ? body.callCount : undefined,
  });
  return NextResponse.json(result);
}
