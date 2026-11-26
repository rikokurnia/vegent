import { NextResponse } from "next/server";
import { getAgentCard } from "@/lib/vegent/providers";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  return NextResponse.json(getAgentCard("web-research", origin));
}
