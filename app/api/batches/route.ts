import { NextResponse } from "next/server";
import { getOverviewSnapshot } from "@/lib/vegent/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const snapshot = await getOverviewSnapshot();
  return NextResponse.json(snapshot);
}
