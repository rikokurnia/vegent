import { NextResponse } from "next/server";
import { getAgentCard } from "@/lib/vegent/providers";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  return NextResponse.json({
    protocol: "a2a-vegent-v1",
    paymentAgent: {
      name: "Vegent",
      role: "Payment Agent",
      endpoint: `${origin}/api/agent`,
    },
    receivingAgents: [
      getAgentCard("marketdata", origin),
      getAgentCard("web-research", origin),
    ],
  });
}
