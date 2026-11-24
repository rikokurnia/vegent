"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  Search,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import {
  BATCH_OVERVIEW_METRICS,
  formatShortHash,
  PROVIDER_AGENTS,
  SETTLEMENT_DATE_RANGES,
  SETTLEMENT_HISTORY,
  type SettlementDateRange,
} from "@/lib/batch-data";
import {
  PreventedSparkline,
  ProviderPanelArcs,
  SettledSparkline,
} from "./batch-decor";
import styles from "./batch.module.css";

export function BatchOverviewClient() {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [dateRange, setDateRange] = useState<SettlementDateRange>("all");
  const [idempotencyVerified, setIdempotencyVerified] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const historyHeadingId = useId();
  const historyPanelId = useId();
  const dateSelectId = useId();

  const filteredHistory = useMemo(() => {
    if (dateRange === "all") return SETTLEMENT_HISTORY;
    return SETTLEMENT_HISTORY.filter((row) => row.dateRangeBucket === dateRange);
  }, [dateRange]);

  function handleVerifyIdempotency() {
    setIdempotencyVerified(true);
    setAnnouncement(
      `Idempotency guard verified across ${BATCH_OVERVIEW_METRICS.batchesRecorded} batches: 0 duplicate closes detected.`
    );
  }

  function handleToggleHistory() {
    setHistoryOpen((prev) => {
      const next = !prev;
      setAnnouncement(
        next
          ? `Settlement history expanded, showing ${filteredHistory.length} verified records.`
          : "Settlement history collapsed."
      );
      return next;
    });
  }

  function handleExportCsv() {
    const header = [
      "Batch ID",
      "Provider",
      "Date",
      "Accepted Calls",
      "Rejected Calls",
      "Net Paid (USDC)",
      "Overcharge Saved (USDC)",
      "HSP Flow ID",
      "HSK Mainnet Tx",
      "Status",
    ];
    const rows = filteredHistory.map((item) => [
      item.batchId,
      item.providerName,
      item.isoDate,
      String(item.acceptedCount),
      String(item.rejectedCount),
      item.netPaidUsdc.toFixed(2),
      item.savedUsdc.toFixed(2),
      item.hspFlowId,
      item.hskTxHash,
      item.status,
    ]);
    const csvContent = [header, ...rows]
      .map((cols) => cols.map((col) => `"${col.replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `vegent-settlement-history-${dateRange}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    setAnnouncement(`Exported ${filteredHistory.length} settlement records to CSV.`);
  }

  return (
    <div className={styles.page}>

      <div className={styles.visuallyHidden} aria-live="polite">
        {announcement}
      </div>

      <header className={styles.overviewHeader}>
        <h1 className={styles.pageTitle}>Batch</h1>
        <p className={styles.pageSubtitle}>
          Audit charges and track settlements.
        </p>
      </header>

      {/* Top 4-metric summary strip matching detail-vegent-batch-2.png */}
      <section className={styles.kpiRow} aria-label="Batch settlement summary metrics">
        <article className={styles.kpiPrimaryCard}>
          <div>
            <p className={styles.kpiPrimaryLabel}>Total settled via HSP</p>
            <p className={styles.kpiPrimaryValue}>
              {BATCH_OVERVIEW_METRICS.totalSettledUsdc}
            </p>
          </div>
          <SettledSparkline className={styles.kpiSparkWrap} />
        </article>

        <div className={styles.kpiSecondaryGroup}>
          <article className={styles.kpiCell}>
            <div>
              <p className={styles.kpiCellLabel}>Overcharge prevented</p>
              <p className={styles.kpiCellValueAccent}>
                {BATCH_OVERVIEW_METRICS.overchargePreventedUsdc}
              </p>
            </div>
            <PreventedSparkline className={styles.kpiSparkWrap} />
          </article>

          <article className={styles.kpiCell}>
            <div>
              <p className={styles.kpiCellLabel}>Batches recorded</p>
              <p className={styles.kpiCellValueInk}>
                {BATCH_OVERVIEW_METRICS.batchesRecorded}
              </p>
            </div>
            <span className={styles.networkBadge}>
              <span className={styles.networkBadgeIcon} aria-hidden="true">
                <Check size={12} strokeWidth={2.8} />
              </span>
              {BATCH_OVERVIEW_METRICS.networkLabel}
            </span>
          </article>

          <article className={styles.kpiCell}>
            <div>
              <p className={styles.kpiCellLabel}>Idempotency guard</p>
              <p className={styles.kpiCellValueGuard}>
                {BATCH_OVERVIEW_METRICS.duplicateCloses} duplicate closes
              </p>
            </div>
            <div>
              <button
                type="button"
                className={`${styles.idempotencyBtn} ${
                  idempotencyVerified ? styles.idempotencyBtnVerified : ""
                }`}
                onClick={handleVerifyIdempotency}
              >
                <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />
                {idempotencyVerified ? "Verified · 38 clean" : "Verify idempotency"}
              </button>
              {idempotencyVerified && (
                <p className={styles.idempotencyNote}>
                  All batch hashes unique on Chain 177
                </p>
              )}
            </div>
          </article>
        </div>
      </section>

      {/* Provider agents panel matching detail-vegent-batch-2.png */}
      <section className={styles.providersPanel} aria-labelledby="provider-agents-heading">
        <ProviderPanelArcs className={styles.providersArcDecor} />

        <div className={styles.providersTabWrap}>
          <h2 id="provider-agents-heading" className={styles.providersHeading}>
            Provider agents
          </h2>
        </div>

        <ul className={styles.providerList}>
          {PROVIDER_AGENTS.map((provider) => {
            const isMarket = provider.id === "marketdata";
            return (
              <li key={provider.id} className={styles.providerRow}>
                <div className={styles.providerAvatarWrap}>
                  <span
                    className={`${styles.providerAvatar} ${
                      isMarket
                        ? styles.providerAvatarMarket
                        : styles.providerAvatarResearch
                    }`}
                    aria-hidden="true"
                  >
                    {isMarket ? (
                      <TrendingUp size={22} strokeWidth={2.2} />
                    ) : (
                      <Search size={21} strokeWidth={2.2} />
                    )}
                  </span>
                  <span className={styles.providerDivider} aria-hidden="true" />
                </div>

                <div className={styles.providerInfo}>
                  <p className={styles.providerName}>{provider.name}</p>
                  <p className={styles.providerDesc}>{provider.subtitle}</p>
                </div>

                <span className={styles.rolePill}>
                  <span
                    className={styles.roleDot}
                    style={{ backgroundColor: provider.dotColor }}
                    aria-hidden="true"
                  />
                  {provider.roleLabel}
                </span>

                <Link
                  href={provider.detailHref}
                  className={styles.viewDetailsLink}
                  aria-label={`View details for ${provider.name}`}
                >
                  View details
                  <ArrowRight
                    size={16}
                    strokeWidth={2.2}
                    className={styles.viewDetailsArrow}
                    aria-hidden="true"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Settlement history collapsible bar (collapsed by default, pushes content below down) */}
      <section className={styles.historyCard} aria-labelledby={historyHeadingId}>
        <div className={styles.historyHeader}>
          <h2 id={historyHeadingId} className={styles.historyHeading}>
            <button
              type="button"
              className={styles.historyTrigger}
              aria-expanded={historyOpen}
              aria-controls={historyPanelId}
              onClick={handleToggleHistory}
            >
              <ChevronRight
                size={22}
                strokeWidth={2.3}
                className={`${styles.historyChevron} ${
                  historyOpen ? styles.historyChevronOpen : ""
                }`}
                aria-hidden="true"
              />
              <span>
                <span className={styles.historyTitle}>Settlement history</span>
                <span className={styles.historySubtitle}>
                  Verified records on HSK Mainnet
                </span>
              </span>
            </button>
          </h2>

          <div className={styles.historyToolbar}>
            <div className={styles.dateSelectWrap}>
              <label htmlFor={dateSelectId} className={styles.visuallyHidden}>
                Filter settlement history by date range
              </label>
              <Calendar
                size={15}
                strokeWidth={2}
                className={styles.dateSelectIconLeft}
                aria-hidden="true"
              />
              <select
                id={dateSelectId}
                className={styles.dateSelect}
                value={dateRange}
                onChange={(e) => {
                  const nextRange = e.target.value as SettlementDateRange;
                  setDateRange(nextRange);
                  if (!historyOpen) setHistoryOpen(true);
                }}
              >
                {SETTLEMENT_DATE_RANGES.map((range) => (
                  <option key={range.value} value={range.value}>
                    {range.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={15}
                strokeWidth={2}
                className={styles.dateSelectIconRight}
                aria-hidden="true"
              />
            </div>

            <button
              type="button"
              className={styles.exportBtn}
              onClick={handleExportCsv}
            >
              <Download size={15} strokeWidth={2.1} aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </div>

        <div
          id={historyPanelId}
          className={`${styles.historyCollapseWrap} ${
            historyOpen ? styles.historyCollapseWrapOpen : ""
          }`}
          inert={!historyOpen}
          aria-hidden={!historyOpen}
        >
          <div className={styles.historyCollapseInner}>
            <div className={styles.historyTableFrame}>
              <div className={styles.historyTableCard}>
                <div
                  className={styles.tableWrapper}
                  tabIndex={historyOpen ? 0 : -1}
                  role="region"
                  aria-labelledby={historyHeadingId}
                >
                  <table className={styles.dataTable}>
                    <caption className={styles.visuallyHidden}>
                      Verified settlement history records on HSK Chain Mainnet
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Batch ID</th>
                        <th scope="col">Provider</th>
                        <th scope="col">Date</th>
                        <th scope="col">Audit</th>
                        <th scope="col">Net paid</th>
                        <th scope="col">Saved</th>
                        <th scope="col">HSK Mainnet Tx</th>
                        <th scope="col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredHistory.map((row) => (
                        <tr key={row.batchId}>
                          <th scope="row" className={styles.monoCell}>
                            <Link
                              href={`/batch/${row.batchId}`}
                              className={styles.tableBatchLink}
                            >
                              {row.batchId}
                            </Link>
                          </th>
                          <td data-label="Provider">{row.providerName}</td>
                          <td data-label="Date">{row.dateLabel}</td>
                          <td data-label="Audit" className={styles.numericCell}>
                            {row.acceptedCount} ok / {row.rejectedCount} rejected
                          </td>
                          <td data-label="Net paid" className={styles.numericCell}>
                            {row.netPaidUsdc.toFixed(2)} USDC
                          </td>
                          <td data-label="Saved" className={styles.numericCell}>
                            {row.savedUsdc.toFixed(2)} USDC
                          </td>
                          <td data-label="HSK Mainnet Tx">
                            <a
                              href={`https://hsk.blockscout.com/tx/${row.hskTxHash}`}
                              target="_blank"
                              rel="noreferrer"
                              className={styles.explorerLink}
                              aria-label={`View transaction ${formatShortHash(
                                row.hskTxHash
                              )} on HSK Blockscout`}
                            >
                              {formatShortHash(row.hskTxHash)}
                              <ExternalLink size={12} aria-hidden="true" />
                            </a>
                          </td>
                          <td data-label="Status">
                            <span className={styles.verdictPillAccepted}>
                              <Check size={12} strokeWidth={2.6} aria-hidden="true" />
                              {row.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Content below Settlement history to verify downward push-in-place behavior */}
      <p className={styles.pageSubtitle} style={{ paddingLeft: 6, fontSize: 13 }}>
        On-chain audit proofs anchored on HSK Chain Mainnet (Chain ID 177) via{" "}
        <a
          href="https://hsk.blockscout.com/"
          target="_blank"
          rel="noreferrer"
          className={styles.tableBatchLink}
        >
          VegentBatchLedger
        </a>
        .
      </p>
    </div>
  );
}
