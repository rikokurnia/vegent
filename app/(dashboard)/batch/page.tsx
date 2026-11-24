import type { Metadata } from "next";
import { BatchOverviewClient } from "@/components/batch/batch-overview-client";

export const metadata: Metadata = {
  title: "Batches",
  description: "Audit charges and track settlements across Vegent provider batches.",
};

export default function BatchOverviewPage() {
  return <BatchOverviewClient />;
}
