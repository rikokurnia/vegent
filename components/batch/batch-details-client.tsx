"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Layers3,
  Link2,
  Play,
  RotateCcw,
  X,
} from "lucide-react";
import {
  formatShortHash,
  isEvmTransactionHash,
  formatUsd,
} from "@/lib/batch-data";
import { proofLink } from "@/app/(dashboard)/agent/agent-data";
import type { ExtendedBatchRecord } from "@/lib/vegent/types";
import { VegentWingMark } from "./batch-decor";
import styles from "./batch.module.css";

type ReceiptFilter = "all" | "rejected";

interface BatchDetailsClientProps {
  initialBatch: ExtendedBatchRecord;
  readOnly?: boolean;
}

export function BatchDetailsClient({ initialBatch, readOnly = false }: BatchDetailsClientProps) {
  const [batch, setBatch] = useState<ExtendedBatchRecord>(initialBatch);
  const [liveMode, setLiveMode] = useState(true);
  const [auditMessage, setAuditMessage] = useState("");
  const [filter, setFilter] = useState<ReceiptFilter>("all");
  const hspOrderLink = proofLink(batch.hspReceiptUrl);
  const [isRunning, setIsRunning] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const liveLabelId = useId();
  const receiptsHeadingId = useId();
  const allTabId = useId();
  const rejectedTabId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const totalCalls = batch.receipts.length;
  const acceptedCount = batch.receipts.filter((r) => r.verdict === "accepted").length;
  const rejectedCount = batch.receipts.filter((r) => r.verdict === "rejected").length;
  const acceptedPct = totalCalls > 0 ? Math.round((acceptedCount / totalCalls) * 100) : 0;
  const rejectedPct = totalCalls > 0 ? 100 - acceptedPct : 0;

  const visibleReceipts =
    filter === "rejected"
      ? batch.receipts.filter((r) => r.verdict === "rejected")
      : batch.receipts;

  async function handleRunDisputedBatch() {
    if (readOnly || isRunning) return;
    setIsRunning(true);
    setAnnouncement(`Running deterministic audit for ${batch.providerName} batch ${batch.id}.`);

    try {
      const response = await fetch(`/api/batches/${encodeURIComponent(batch.id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ liveMode }),
        cache: "no-store",
      });
      if (response.status === 404) {
        setAuditMessage("The server no longer has this batch. You can still review its receipts here.");
        return;
      }
      if (!response.ok) throw new Error();
      const updated = (await response.json()) as ExtendedBatchRecord;
      setBatch(updated);
      setAuditMessage(liveMode
        ? updated.hspStatusNote ?? (updated.hspSettlement === "settled"
          ? "The batch is settled."
          : "The batch is pending settlement.")
        : `Replay: ${acceptedCount} accepted, ${rejectedCount} rejected. No payment submitted.`);
    } catch {
      setAuditMessage("Couldn’t run the batch audit. Try again.");
    } finally {
      setIsRunning(false);
    }
  }

  function handleResetDemoBatch() {
    setBatch(initialBatch);
    setAuditMessage("");
    setFilter("all");
    setAnnouncement("Batch reset to pre-settlement audit state.");
  }

  function handleTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();

    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % 2;
    if (event.key === "ArrowLeft") nextIndex = (index + 1) % 2;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = 1;

    const nextFilter: ReceiptFilter = nextIndex === 0 ? "all" : "rejected";
    setFilter(nextFilter);
    tabRefs.current[nextIndex]?.focus();
  }

  const isSettledNow = batch.hspSettlement === "settled";
  const wasMutatedFromInitial =
    initialBatch.hspSettlement === "pending" && isSettledNow;

  return (
    <div className={styles.page}>

      <div className={styles.visuallyHidden} aria-live="polite">
        {announcement}
      </div>

      {/* Top Breadcrumb + Title + Actions matching Vegent batch audit overview-1.png */}
      <header className={styles.detailsTopBar}>
        <Link href="/batch" className={styles.backLink}>
          <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
          Batch
        </Link>

        <div className={styles.detailsHeaderRow}>
          <h1 className={styles.pageTitle}>Batch details</h1>

          {!readOnly && <div className={styles.detailsHeaderActions}>
            <div className={styles.liveToggleWrap}>
              <span id={liveLabelId} className={styles.liveToggleLabel}>
                Live mode
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={liveMode}
                aria-labelledby={liveLabelId}
                className={`${styles.switchBtn} ${liveMode ? styles.switchBtnOn : ""}`}
                onClick={() => {
                  const next = !liveMode;
                  setLiveMode(next);
                  setAnnouncement(`Live mode ${next ? "enabled" : "disabled"}.`);
                }}
              >
                <span className={styles.switchThumb} />
              </button>
            </div>

            <span className={styles.headerActionDivider} aria-hidden="true" />

            <button
              type="button"
              className={styles.runDisputedBtn}
              onClick={handleRunDisputedBatch}
              disabled={isRunning}
            >
              <Play size={14} fill="currentColor" strokeWidth={2} aria-hidden="true" />
              {isRunning ? "Auditing batch…" : "Run Disputed Batch"}
            </button>
          </div>}
        </div>
      </header>

      {readOnly && (
        <p className={styles.auditNoticeBanner} role="status">
          Showing receipts from this browser tab. The server record is unavailable, so settlement controls and proof status are hidden.
        </p>
      )}

      {auditMessage && (
        <div className={styles.auditNoticeBanner} role="status">
          <span>{auditMessage}{wasMutatedFromInitial && batch.hskStatusNote ? ` ${batch.hskStatusNote}` : ""}</span>
          <button
            type="button"
            onClick={handleResetDemoBatch}
            className={`${styles.idempotencyBtn} ${styles.resetDemoBtn}`}
          >
            <RotateCcw size={13} aria-hidden="true" />
            Reset state
          </button>
        </div>
      )}

      {/* Upper Dark Navy Frame: Net payable + Batch audit */}
      <section className={styles.auditSummaryFrame} aria-label="Batch audit summary">
        <article className={styles.netPayableCard}>
          <svg
            className={styles.netPayableArcs}
            viewBox="0 0 420 140"
            fill="none"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M90 140 C165 82, 235 66, 330 68"
              stroke="rgba(180,210,255,0.45)"
              strokeWidth="1.2"
            />
            <path
              d="M125 140 C190 95, 255 86, 350 92"
              stroke="rgba(180,210,255,0.35)"
              strokeWidth="1.1"
            />
          </svg>

          <VegentWingMark className={styles.netPayableLogo} />

          <div>
            <p className={styles.netPayableLabel}>Net payable</p>
            <p className={styles.netPayableAmount}>
              {batch.netPayableUsdc.toFixed(2)} USDC
            </p>
            <p className={styles.netPayableSaved}>
              {batch.savedUsdc.toFixed(2)} USDC saved
            </p>
          </div>

          <span className={styles.netPayableDivider} aria-hidden="true" />

          <div className={styles.billedCol}>
            <p className={styles.billedAmount}>{batch.billedUsdc.toFixed(2)} USDC</p>
            <p className={styles.billedCaption}>Billed</p>
          </div>
        </article>

        <article className={styles.batchAuditCard}>
          <p className={styles.batchAuditLabel}>Batch audit</p>
          <p className={styles.batchAuditTotal}>{totalCalls} calls</p>

          <div
            className={styles.progressTrack}
            role="img"
            aria-label={`${acceptedPct}% accepted (${acceptedCount} calls), ${rejectedPct}% rejected (${rejectedCount} calls)`}
          >
            <div
              className={styles.progressAccepted}
              style={{ width: `${acceptedPct}%` }}
            >
              {acceptedPct}%
            </div>
            {rejectedPct > 0 && (
              <div
                className={styles.progressRejected}
                style={{ width: `${rejectedPct}%` }}
              >
                {rejectedPct}%
              </div>
            )}
          </div>

          <div className={styles.auditLegend}>
            <span className={styles.legendItem}>
              <span className={styles.legendSwatchAccepted} aria-hidden="true" />
              {acceptedCount} accepted
            </span>
            <span className={styles.legendItem}>
              <span className={styles.legendSwatchRejected} aria-hidden="true" />
              {rejectedCount} rejected
            </span>
          </div>
        </article>
      </section>

      {/* Lower Dark Navy Frame: Call receipts table + All / Rejected filters */}
      <section className={styles.receiptsPanel} aria-labelledby={receiptsHeadingId}>
        <div className={styles.receiptsHeader}>
          <h2 id={receiptsHeadingId} className={styles.receiptsHeading}>
            Call receipts
          </h2>

          <div
            role="tablist"
            aria-label="Filter call receipts"
            className={styles.filterTablist}
          >
            <button
              ref={(el) => {
                tabRefs.current[0] = el;
              }}
              id={allTabId}
              type="button"
              role="tab"
              aria-selected={filter === "all"}
              tabIndex={filter === "all" ? 0 : -1}
              className={styles.filterTab}
              onClick={() => setFilter("all")}
              onKeyDown={(e) => handleTabKeyDown(e, 0)}
            >
              All {totalCalls}
            </button>
            <button
              ref={(el) => {
                tabRefs.current[1] = el;
              }}
              id={rejectedTabId}
              type="button"
              role="tab"
              aria-selected={filter === "rejected"}
              tabIndex={filter === "rejected" ? 0 : -1}
              className={styles.filterTab}
              onClick={() => setFilter("rejected")}
              onKeyDown={(e) => handleTabKeyDown(e, 1)}
            >
              Rejected {rejectedCount}
            </button>
          </div>

          <div className={styles.providerBadgeRight}>
            <VegentWingMark className={styles.providerBadgeMark} />
            <span>{batch.providerName}</span>
          </div>
        </div>

        <div className={styles.receiptsSurface}>
          <div
            role="tabpanel"
            aria-labelledby={filter === "all" ? allTabId : rejectedTabId}
            tabIndex={0}
          >
            <div
              className={styles.tableWrapper}
              tabIndex={0}
              role="region"
              aria-labelledby={receiptsHeadingId}
            >
              <table className={styles.dataTable}>
                <caption className={styles.visuallyHidden}>
                  Call receipts for {batch.providerName} batch {batch.id}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Request ID</th>
                    <th scope="col">Tool</th>
                    <th scope="col">Quoted price</th>
                    <th scope="col">Verdict</th>
                    <th scope="col">Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleReceipts.length === 0 ? (
                    <tr>
                      <td colSpan={5} className={styles.emptyStateRow}>
                        No rejected call receipts in this batch.
                      </td>
                    </tr>
                  ) : (
                    visibleReceipts.map((receipt) => {
                      const isRejected = receipt.verdict === "rejected";
                      return (
                        <tr
                          key={receipt.id}
                          className={isRejected ? styles.rowRejected : undefined}
                        >
                          <th scope="row" className={styles.monoCell}>
                            {receipt.requestId}
                          </th>
                          <td data-label="Tool">{receipt.tool}</td>
                          <td data-label="Quoted price" className={styles.numericCell}>
                            {formatUsd(receipt.quotedPrice)}
                          </td>
                          <td data-label="Verdict">
                            {isRejected ? (
                              <span className={styles.verdictPillRejected}>
                                <X size={12} strokeWidth={2.7} aria-hidden="true" />
                                Rejected
                              </span>
                            ) : (
                              <span className={styles.verdictPillAccepted}>
                                <Check size={12} strokeWidth={2.7} aria-hidden="true" />
                                Accepted
                              </span>
                            )}
                          </td>
                          <td data-label="Reason">
                            {receipt.reason ?? "—"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {!readOnly && <div className={styles.settlementFooter}>
            <div className={styles.settlementItem}>
              <Layers3 size={18} strokeWidth={1.9} color="#3a4b73" aria-hidden="true" />
              <span className={styles.settlementLabel}>HSP QA settlement</span>
              <span className={batch.hspSettlement === "settled" ? styles.statusSettledPill : styles.statusPendingPill}>
                {batch.hspSettlement === "settled" ? "Settled" : batch.hspStatus === "pending_confirmation" ? "Awaiting confirmation" : "Pending"}
              </span>
              {hspOrderLink ? (
                <a href={hspOrderLink} target="_blank" rel="noreferrer" className={styles.explorerLink}>
                  HSP QA order <ExternalLink size={12} aria-hidden="true" />
                </a>
              ) : batch.hspFlowId && (
                <span className={`${styles.monoCell} ${styles.flowIdText}`}>{batch.hspFlowId}</span>
              )}
              {isEvmTransactionHash(batch.hspSepoliaTxHash) && (
                <a
                  href={`https://sepolia.etherscan.io/tx/${batch.hspSepoliaTxHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className={styles.explorerLink}
                >
                  Sepolia transaction <ExternalLink size={12} aria-hidden="true" />
                </a>
              )}
            </div>

            <span className={styles.settlementDivider} aria-hidden="true" />

            <div className={`${styles.settlementItem} ${styles.settlementItemRight}`}>
              <Link2 size={18} strokeWidth={1.9} color="#3a4b73" aria-hidden="true" />
              <span className={styles.settlementLabel}>HSK Mainnet record</span>
              {batch.hskMainnetRecord === "settled" ? (
                <>
                  <span className={styles.statusSettledPill}>
                    <Check size={12} strokeWidth={2.7} aria-hidden="true" />
                    {isEvmTransactionHash(batch.hskTxHash) ? "Recorded" : "Sample record"}
                  </span>
                  {isEvmTransactionHash(batch.hskTxHash) && (
                    <a
                      href={`https://hsk.blockscout.com/tx/${batch.hskTxHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className={styles.explorerLink}
                    >
                      {formatShortHash(batch.hskTxHash)}
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  )}
                </>
              ) : (
                <span className={styles.statusPendingPill}>Pending</span>
              )}
            </div>
          </div>}
        </div>
      </section>
    </div>
  );
}
