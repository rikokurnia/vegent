import type { Metadata } from "next";
import { BatchOverviewClient } from "@/components/batch/batch-overview-client";
import { getOverviewSnapshot } from "@/lib/vegent/store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Batches",
  description: "Audit charges and track settlements across Vegent provider batches.",
};

export default async function BatchOverviewPage() {
  const snapshot = await getOverviewSnapshot();
  return <BatchOverviewClient initialData={snapshot} />;
}
