"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { loadBatchSnapshot, readBatchSnapshot, type BatchSnapshot } from "@/lib/vegent/batch-snapshot";
import type { ExtendedBatchRecord } from "@/lib/vegent/types";
import { BatchDetailsClient } from "./batch-details-client";
import styles from "./batch.module.css";

export function BatchRecovery({ batchId }: { batchId: string }) {
  const [snapshot, setSnapshot] = useState<BatchSnapshot>();
  const [liveBatch, setLiveBatch] = useState<ExtendedBatchRecord>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setSnapshot(loadBatchSnapshot(batchId));

    async function load() {
      try {
        const response = await fetch(`/api/batches/${encodeURIComponent(batchId)}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) return;
        const record: ExtendedBatchRecord = await response.json();
        if (readBatchSnapshot(record, batchId) && !controller.signal.aborted) setLiveBatch(record);
      } catch {
        // A stored copy can still be read when the server instance is unavailable.
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [batchId]);

  if (liveBatch) return <BatchDetailsClient key="live" initialBatch={liveBatch} />;

  if (snapshot) {
    return <BatchDetailsClient key="receipts" readOnly initialBatch={{
      ...snapshot, hspSettlement: "pending", hskMainnetRecord: "pending",
    }} />;
  }

  return (
    <div className={styles.page}>
      <header className={styles.detailsTopBar}>
        <Link href="/batch" className={styles.backLink}>
          <ArrowLeft size={16} aria-hidden="true" /> Batches
        </Link>
        <h1 className={styles.pageTitle}>{loading ? "Batch details" : "Batch unavailable"}</h1>
        <p className={styles.pageSubtitle} role="status">
          {loading
            ? "Looking up the audit receipts…"
            : "This audit isn’t available on the server or in this browser tab. Open the original Agent tab or run a new audit."}
        </p>
      </header>
    </div>
  );
}
