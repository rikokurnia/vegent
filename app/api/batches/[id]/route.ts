import { NextResponse } from "next/server";
import { runOrSettleBatchById } from "@/lib/vegent/orchestrator";
import { getBatchRecord } from "@/lib/vegent/store";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const batch = await getBatchRecord(id);
  if (!batch) {
    return NextResponse.json({ error: "Batch not found." }, { status: 404 });
  }
  return NextResponse.json(batch);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { liveMode?: boolean };
  const updated = await runOrSettleBatchById({
    batchId: id,
    liveMode: body.liveMode !== false,
  });

  if (!updated) {
    return NextResponse.json({ error: "Batch not found." }, { status: 404 });
  }

  return NextResponse.json(updated);
}
