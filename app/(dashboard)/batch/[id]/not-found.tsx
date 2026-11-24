import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import styles from "@/components/batch/batch.module.css";

export default function BatchNotFoundPage() {
  return (
    <div className={styles.page}>
      <header className={styles.detailsTopBar}>
        <Link href="/batch" className={styles.backLink}>
          <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
          Batch
        </Link>
        <h1 className={styles.pageTitle}>Batch not found</h1>
        <p className={styles.pageSubtitle}>
          No audit record matched that batch ID. Return to Batches to inspect active provider runs.
        </p>
      </header>
    </div>
  );
}
