import { ArrowRight, ArrowUpRight, Check, Minus } from "lucide-react";
import Link from "next/link";
import { batchPath, proofLink, type Settlement } from "./agent-data";
import styles from "./agent.module.css";

export function SettlementCard({ result, preview }: { result: Settlement; preview?: boolean }) {
  const hsp = proofLink(result.hspReceiptUrl);
  const hsk = proofLink(result.hskProofUrl);
  const steps = [
    { label: "Batch audited", complete: true },
    { label: "HSP QA settled", complete: true },
    { label: "HSK Mainnet recorded", complete: Boolean(hsk) },
  ];

  return (
    <section className={styles.settlement} aria-label={preview ? "Settlement design preview" : "Settlement result"}>
      <div className={styles.settlementHeading}>
        <h3>{result.rejected > 0 ? "Disputed batch" : "Batch settlement"}</h3>
        <span>{preview ? "Preview" : "Settled"}</span>
      </div>
      <dl className={styles.metrics}>
        <div><dt>Billed</dt><dd>${result.billed}</dd></div>
        <div><dt>Saved</dt><dd>${result.saved}</dd></div>
        <div><dt>Paid</dt><dd>${result.paid}</dd></div>
      </dl>
      <p className={styles.verdict}>{result.accepted} accepted <span aria-hidden="true">·</span> {result.rejected} rejected</p>
      <ol className={styles.proofSteps}>
        {steps.map(({ label, complete }) => (
          <li key={label} data-complete={complete && !preview}>
            <span>{complete && !preview ? <Check size={13} aria-hidden="true" /> : <Minus size={13} aria-hidden="true" />}</span>
            {label}{!preview && !complete && " (unconfirmed)"}
          </li>
        ))}
      </ol>
      {preview && <p className={styles.previewNote}>Sample amounts. No money moved.</p>}
      <div className={styles.proofLinks}>
          {!preview && hsp && <a href={hsp} target="_blank" rel="noreferrer">HSP receipt <ArrowUpRight size={15} aria-hidden="true" /></a>}
          {!preview && hsk && <a href={hsk} target="_blank" rel="noreferrer">HSK Mainnet proof <ArrowUpRight size={15} aria-hidden="true" /></a>}
          <Link href={batchPath(result.batchId)}>View batch <ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
    </section>
  );
}
