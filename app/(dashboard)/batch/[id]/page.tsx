import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BatchDetailsClient } from "@/components/batch/batch-details-client";
import { getBatchRecord } from "@/lib/vegent/store";

export const dynamic = "force-dynamic";

interface BatchDetailsPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: BatchDetailsPageProps): Promise<Metadata> {
  const { id } = await params;
  const batch = await getBatchRecord(id);
  if (!batch) {
    return { title: "Batch not found" };
  }
  return {
    title: `${batch.providerName} · Batch details`,
    description: `Audit summary and call receipts for ${batch.providerName} (${batch.id}).`,
  };
}

export default async function BatchDetailsPage({ params }: BatchDetailsPageProps) {
  const { id } = await params;
  const batch = await getBatchRecord(id);

  if (!batch) {
    notFound();
  }

  return <BatchDetailsClient initialBatch={batch} />;
}
