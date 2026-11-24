"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Pause, Play } from "lucide-react";
import { CobaltFieldCanvas } from "./cobalt-field-canvas";
import styles from "./landing.module.css";

type GuardrailKey = "schema" | "dedup" | "price";

interface ChargeSpec {
  id: string;
  label: string;
  kind: "rejected" | "valid";
  ruleKey?: GuardrailKey;
  requestId: string;
  tool: string;
  quotedUsd: number;
  reason: string;
  bypassedReason?: string;
  desktopClass: string;
  mobileClass?: string;
}

const REJECTED_CALLS: ChargeSpec[] = [
  {
    id: "failed",
    label: "Failed call",
    kind: "rejected",
    ruleKey: "schema",
    requestId: "req_b1c4d99b",
    tool: "get_price (ETH)",
    quotedUsd: 0.01,
    reason: "Provider returned HTTP 502 with broken JSON. Strict Schema Check stopped this charge before payment.",
    bypassedReason: "Strict Schema Check is OFF — your agent would pay $0.01 for a malformed 502 error response.",
    desktopClass: styles.chipRejectedLeft,
  },
  {
    id: "duplicate",
    label: "Duplicate retry",
    kind: "rejected",
    ruleKey: "dedup",
    requestId: "req_d2e67a11",
    tool: "get_price (BTC)",
    quotedUsd: 0.01,
    reason: "Network retry billed the same request_id twice. Deduplicate Retries caught the collision deterministically.",
    bypassedReason: "Deduplicate Retries is OFF — your agent would pay twice for the exact same BTC price call.",
    desktopClass: styles.chipRejectedMid,
  },
  {
    id: "price",
    label: "Price exceeded",
    kind: "rejected",
    ruleKey: "price",
    requestId: "req_c8f5e770",
    tool: "get_price (ETH)",
    quotedUsd: 0.05,
    reason: "Quoted $0.05 (5× the $0.01 cap). Max Unit Price caught silent price-creep and kept $0.05 in your wallet.",
    bypassedReason: "Max Unit Price is OFF — a silent 5× price spike ($0.05) leaked straight into the settlement total.",
    desktopClass: styles.chipRejectedRight,
  },
];

const VALID_CALLS: ChargeSpec[] = [
  {
    id: "valid-left",
    label: "Valid call",
    kind: "valid",
    requestId: "req_8f3a9e2b",
    tool: "get_price (BTC)",
    quotedUsd: 0.01,
    reason: "HTTP 200 OK · Verified JSON schema · Unique request_id · Within $0.01 cap. Routed into the single HSP batch.",
    desktopClass: styles.chipValidLeft,
    mobileClass: styles.mobileValidLeft,
  },
  {
    id: "valid-center",
    label: "Valid call",
    kind: "valid",
    requestId: "req_fa5b320e",
    tool: "get_price (ETH)",
    quotedUsd: 0.01,
    reason: "HTTP 200 OK · Verified JSON schema · Unique request_id · Within $0.01 cap. Converges into one EIP-3009 mandate.",
    desktopClass: styles.chipValidCenter,
    mobileClass: styles.mobileValidCenter,
  },
  {
    id: "valid-right",
    label: "Valid call",
    kind: "valid",
    requestId: "req_7a6d11f0",
    tool: "get_price (BTC)",
    quotedUsd: 0.01,
    reason: "HTTP 200 OK · Verified JSON schema · Unique request_id · Within $0.01 cap. Settled once via HSP QA.",
    desktopClass: styles.chipValidRight,
    mobileClass: styles.mobileValidRight,
  },
];

const GUARDRAIL_CONTROLS: Array<{ key: GuardrailKey; label: string; chipId: string }> = [
  { key: "schema", label: "Strict Schema Check", chipId: "failed" },
  { key: "dedup", label: "Deduplicate Retries", chipId: "duplicate" },
  { key: "price", label: "Max Unit Price $0.01", chipId: "price" },
];

const ALL_CHARGES: ChargeSpec[] = [...REJECTED_CALLS, ...VALID_CALLS];

function formatUsd(value: number): string {
  return `$${value.toFixed(2)}`;
}

export function VegentLanding() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const gateFrameRef = useRef<HTMLElement | null>(null);

  const [motionPaused, setMotionPaused] = useState(false);
  const [hoveredHeroBadge, setHoveredHeroBadge] = useState<"billed" | "approved" | null>(null);
  const [pinnedHeroBadge, setPinnedHeroBadge] = useState<"billed" | "approved" | null>(null);
  const activeHeroBadge = hoveredHeroBadge ?? pinnedHeroBadge;
  const [selectedChargeId, setSelectedChargeId] = useState<string>("price");
  const [guardrails, setGuardrails] = useState<Record<GuardrailKey, boolean>>({
    schema: true,
    dedup: true,
    price: true,
  });

  // Smooth rolling display value for the One HSP payment dollar total
  const blockedCalls = REJECTED_CALLS.filter((c) => c.ruleKey && guardrails[c.ruleKey]);
  const leakedCalls = REJECTED_CALLS.filter((c) => c.ruleKey && !guardrails[c.ruleKey]);
  const blockedAmount = blockedCalls.reduce((sum, item) => sum + item.quotedUsd, 0);
  const targetNetUsd = Number((0.14 - blockedAmount).toFixed(2));
  const approvedCount = 7 + leakedCalls.length;
  const rejectedCount = blockedCalls.length;
  const hasLeaks = leakedCalls.length > 0;

  const [displayNetUsd, setDisplayNetUsd] = useState<number>(0.07);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || motionPaused) {
      setDisplayNetUsd(targetNetUsd);
      return;
    }

    const startVal = displayNetUsd;
    const delta = targetNetUsd - startVal;
    if (Math.abs(delta) < 0.001) return;

    const startTs = performance.now();
    const duration = 280;
    let frame = 0;

    const step = (now: number) => {
      const t = Math.min(1, (now - startTs) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayNetUsd(Number((startVal + delta * eased).toFixed(2)));
      if (t < 1) {
        frame = window.requestAnimationFrame(step);
      }
    };

    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetNetUsd, motionPaused]);

  // Progressive fallback for browsers lacking CSS Scroll-Driven Animations (bidirectional down & reverse up)
  useEffect(() => {
    const rootEl = pageRef.current;
    if (!rootEl) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const supportsCssScrollTimeline =
      typeof CSS !== "undefined" &&
      CSS.supports("(animation-timeline: view()) and (animation-range: entry)");

    const updateScrollFallback = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      rootEl.style.setProperty("--scroll-progress", progress.toFixed(4));

      if (!supportsCssScrollTimeline && !reduced && !motionPaused) {
        const heroOffset = Math.min(28, progress * 90);
        rootEl.style.setProperty("--gate-scroll-y", `${-heroOffset.toFixed(1)}px`);
      } else {
        rootEl.style.removeProperty("--gate-scroll-y");
      }
    };

    let io: IntersectionObserver | null = null;
    const scrollEls = Array.from(rootEl.querySelectorAll<HTMLElement>("[data-scroll-animate]"));

    if (!supportsCssScrollTimeline && !reduced && !motionPaused && scrollEls.length > 0) {
      const thresholds = Array.from({ length: 41 }, (_, i) => i / 40);
      io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const el = entry.target as HTMLElement;
            const ratio = Math.min(1, entry.intersectionRatio * 1.45);
            const yOffset = (1 - ratio) * 24;
            el.style.opacity = String(0.28 + ratio * 0.72);
            el.style.transform = `translate3d(0, ${yOffset.toFixed(1)}px, 0) scale(${(0.985 + ratio * 0.015).toFixed(4)})`;
          }
        },
        { threshold: thresholds }
      );
      scrollEls.forEach((el) => io?.observe(el));
    } else {
      scrollEls.forEach((el) => {
        el.style.opacity = "";
        el.style.transform = "";
      });
    }

    window.addEventListener("scroll", updateScrollFallback, { passive: true });
    updateScrollFallback();

    return () => {
      window.removeEventListener("scroll", updateScrollFallback);
      io?.disconnect();
    };
  }, [motionPaused]);

  // Subtle 3D tilt on the Titanium Audit Gate frame (desktop hover only, reduced-motion safe)
  const handleGatePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse" || motionPaused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const frame = gateFrameRef.current;
    if (!frame) return;
    const rect = frame.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    frame.style.setProperty("--tilt-x", `${(-ny * 4.5).toFixed(2)}deg`);
    frame.style.setProperty("--tilt-y", `${(nx * 5.5).toFixed(2)}deg`);
  };

  const handleGatePointerLeave = () => {
    const frame = gateFrameRef.current;
    if (!frame) return;
    frame.style.setProperty("--tilt-x", "0deg");
    frame.style.setProperty("--tilt-y", "0deg");
  };

  const toggleGuardrail = (key: GuardrailKey, chipId: string) => {
    setGuardrails((prev) => ({ ...prev, [key]: !prev[key] }));
    setSelectedChargeId(chipId);
  };

  const resetGuardrails = () => {
    setGuardrails({ schema: true, dedup: true, price: true });
    setSelectedChargeId("price");
  };

  const selectedCharge =
    ALL_CHARGES.find((item) => item.id === selectedChargeId) ?? REJECTED_CALLS[2];
  const isSelectedBypassed =
    selectedCharge.kind === "rejected" &&
    selectedCharge.ruleKey !== undefined &&
    !guardrails[selectedCharge.ruleKey];

  return (
    <div
      ref={pageRef}
      className={styles.page}
      data-motion-paused={motionPaused ? "true" : "false"}
    >
      <div className={styles.scrollRail} aria-hidden="true">
        <div className={styles.scrollRailBar} />
      </div>

      <section className={styles.heroBand} aria-labelledby="hero-heading">
        <CobaltFieldCanvas variant="hero" paused={motionPaused} />

        <header className={styles.header}>
          <div className={styles.headerInner}>
            <Link href="/" className={styles.brandLink} aria-label="Vegent home">
              <img
                src="/vegent/vegent-logo.png"
                alt=""
                width={32}
                height={32}
                className={styles.brandMark}
              />
              <span className={styles.brandName}>Vegent</span>
            </Link>

            <nav className={styles.nav} aria-label="Primary">
              <div className={styles.navLinks}>
                <a href="#how-it-works" className={styles.navLink}>
                  How it works
                </a>
                <a href="#proof" className={styles.navLink}>
                  Proof
                </a>
              </div>
              <Link href="/agent" className={styles.navCta}>
                <span>Try Live Audit</span>
                <ArrowRight className={styles.ctaArrow} strokeWidth={2} aria-hidden="true" />
              </Link>
            </nav>
          </div>
        </header>

        <div className={`${styles.heroContent} ${styles.heroLayer}`}>
          <h1 id="hero-heading" className={styles.heroTitle}>
            Catch bad charges.
            <span className={styles.heroTitleBreak}>Before your agent pays.</span>
          </h1>

          <p className={styles.heroSubtitle}>
            Vegent audits every receiving agent’s bill and settles only valid calls via HSP.
          </p>

          <div className={styles.heroActions}>
            <Link href="/agent" className={styles.primaryCta}>
              <span>Try Live Audit</span>
              <ArrowRight className={styles.ctaArrow} strokeWidth={2} aria-hidden="true" />
            </Link>
            <Link href="/batch" className={styles.secondaryCta}>
              View proof
            </Link>
          </div>

          <p className={styles.heroNote}>No wallet required to try the audit.</p>
        </div>

        <div
          className={`${styles.gateStage} ${styles.heroLayer}`}
          onPointerMove={handleGatePointerMove}
          onPointerLeave={handleGatePointerLeave}
        >
          <div className={styles.gateParallaxLayer}>
            <figure ref={gateFrameRef} className={styles.gateFrame}>
              <img
                src="/vegent/titanium-audit-gate.png"
                alt="Titanium Vegent audit gate filtering billed receipts down to one approved receipt"
                width={2170}
                height={725}
                fetchPriority="high"
                decoding="async"
                className={styles.gateImage}
              />

              <div className={styles.gateScanOverlay} aria-hidden="true">
                <div className={styles.gateScanSweep} />
              </div>

              <button
                type="button"
                aria-pressed={pinnedHeroBadge === "billed"}
                className={`${styles.gateBadge} ${styles.gateBadgeBilled} ${
                  activeHeroBadge === "billed" ? styles.gateBadgeActive : ""
                }`}
                onMouseEnter={() => setHoveredHeroBadge("billed")}
                onMouseLeave={() => setHoveredHeroBadge(null)}
                onClick={() =>
                  setPinnedHeroBadge((prev) => (prev === "billed" ? null : "billed"))
                }
                aria-label="Billed $0.14 — inspect raw batch bill breakdown"
              >
                <span>Billed</span>
                <span className={styles.gateBadgeValue}>$0.14</span>
              </button>

              <button
                type="button"
                aria-pressed={pinnedHeroBadge === "approved"}
                className={`${styles.gateBadge} ${styles.gateBadgeApproved} ${
                  activeHeroBadge === "approved" ? styles.gateBadgeActive : ""
                }`}
                onMouseEnter={() => setHoveredHeroBadge("approved")}
                onMouseLeave={() => setHoveredHeroBadge(null)}
                onClick={() =>
                  setPinnedHeroBadge((prev) => (prev === "approved" ? null : "approved"))
                }
                aria-label="Approved $0.07 — inspect clean HSP settlement summary"
              >
                <span>Approved</span>
                <span className={styles.gateBadgeValue}>$0.07</span>
              </button>
            </figure>

            <div className={styles.gateReadoutSlot} aria-live="polite">
              {activeHeroBadge === "billed" && (
                <div className={styles.gateReadoutPill}>
                  <span
                    className={styles.gateReadoutDot}
                    style={{ backgroundColor: "#f59e0b" }}
                    aria-hidden="true"
                  />
                  <span>10 calls billed · 1 schema error, 1 duplicate retry, 1 price spike</span>
                </div>
              )}
              {activeHeroBadge === "approved" && (
                <div className={styles.gateReadoutPill}>
                  <span
                    className={styles.gateReadoutDot}
                    style={{ backgroundColor: "#5ea0ff" }}
                    aria-hidden="true"
                  />
                  <span>7 verified calls · $0.07 settled in 1 EIP-3009 HSP transaction</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <main>
        <section id="how-it-works" className={styles.auditSection} aria-labelledby="audit-heading">
          <div className={`${styles.auditInner} ${styles.scrollBand}`} data-scroll-animate="true">
            <h2 id="audit-heading" className={styles.auditHeading}>
              Three bad charges. One clean payment.
            </h2>
            <p className={styles.auditSubtitle}>10 charges billed · $0.14</p>

            {/* Desktop & tablet spatial convergence diagram aligned directly to vegent-converge-ribbons.svg */}
            <div
              className={styles.diagramDesktop}
              role="group"
              aria-label="Interactive audit diagram showing failed call, duplicate retry, and price exceeded stopped at rejection markers while valid calls converge into one HSP payment"
            >
              <img
                src="/vegent/vegent-converge-ribbons.svg"
                alt=""
                width={840}
                height={460}
                loading="lazy"
                className={`${styles.ribbonsGraphic} ${motionPaused ? styles.ribbonsPaused : ""}`}
              />

              <div
                className={`${styles.mergeGlow} ${hasLeaks ? styles.mergeGlowWarn : ""}`}
                aria-hidden="true"
              />

              <svg
                className={styles.rejectedOverlaySvg}
                viewBox="0 0 1000 520"
                fill="none"
                aria-hidden="true"
              >
                {/* Failed call dashed vertical path stopping dead at amber X */}
                <line
                  x1="86"
                  y1="88"
                  x2="86"
                  y2="188"
                  className={`${styles.rejectedDashLine} ${
                    guardrails.schema ? styles.rejectedDashLineAnimated : styles.rejectedDashLineBypassed
                  } ${selectedChargeId === "failed" ? styles.rejectedDashLineSelected : ""}`}
                />
                {guardrails.schema && (
                  <>
                    <circle
                      cx="86"
                      cy="90"
                      r="3"
                      className={`${styles.rejectedDropDot} ${styles.rejectedDropDotActive}`}
                    />
                    <circle
                      cx="86"
                      cy="206"
                      r="11"
                      className={`${styles.rejectedStopRing} ${styles.rejectedStopRingActive}`}
                    />
                  </>
                )}
                <path
                  d="M79 199 L93 213 M93 199 L79 213"
                  className={`${styles.rejectedStopMark} ${
                    !guardrails.schema ? styles.rejectedStopMarkBypassed : ""
                  } ${selectedChargeId === "failed" ? styles.rejectedStopMarkSelected : ""}`}
                />

                {/* Duplicate retry dashed vertical path stopping dead at amber X */}
                <line
                  x1="360"
                  y1="104"
                  x2="360"
                  y2="204"
                  className={`${styles.rejectedDashLine} ${
                    guardrails.dedup ? styles.rejectedDashLineAnimated : styles.rejectedDashLineBypassed
                  } ${selectedChargeId === "duplicate" ? styles.rejectedDashLineSelected : ""}`}
                />
                {guardrails.dedup && (
                  <>
                    <circle
                      cx="360"
                      cy="106"
                      r="3"
                      className={`${styles.rejectedDropDot} ${styles.rejectedDropDotActive} ${styles.delayB}`}
                    />
                    <circle
                      cx="360"
                      cy="222"
                      r="11"
                      className={`${styles.rejectedStopRing} ${styles.rejectedStopRingActive} ${styles.delayB}`}
                    />
                  </>
                )}
                <path
                  d="M353 215 L367 229 M367 215 L353 229"
                  className={`${styles.rejectedStopMark} ${
                    !guardrails.dedup ? styles.rejectedStopMarkBypassed : ""
                  } ${selectedChargeId === "duplicate" ? styles.rejectedStopMarkSelected : ""}`}
                />

                {/* Price exceeded dashed vertical path stopping dead at amber X */}
                <line
                  x1="892"
                  y1="150"
                  x2="892"
                  y2="250"
                  className={`${styles.rejectedDashLine} ${
                    guardrails.price ? styles.rejectedDashLineAnimated : styles.rejectedDashLineBypassed
                  } ${selectedChargeId === "price" ? styles.rejectedDashLineSelected : ""}`}
                />
                {guardrails.price && (
                  <>
                    <circle
                      cx="892"
                      cy="152"
                      r="3"
                      className={`${styles.rejectedDropDot} ${styles.rejectedDropDotActive} ${styles.delayC}`}
                    />
                    <circle
                      cx="892"
                      cy="268"
                      r="11"
                      className={`${styles.rejectedStopRing} ${styles.rejectedStopRingActive} ${styles.delayC}`}
                    />
                  </>
                )}
                <path
                  d="M885 261 L899 275 M899 261 L885 275"
                  className={`${styles.rejectedStopMark} ${
                    !guardrails.price ? styles.rejectedStopMarkBypassed : ""
                  } ${selectedChargeId === "price" ? styles.rejectedStopMarkSelected : ""}`}
                />
              </svg>

              {REJECTED_CALLS.map((item) => {
                const bypassed = item.ruleKey ? !guardrails[item.ruleKey] : false;
                const selected = selectedChargeId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSelectedChargeId(item.id)}
                    className={`${styles.chargeChip} ${item.desktopClass} ${
                      selected ? styles.chargeChipSelectedRejected : ""
                    } ${bypassed ? styles.chargeChipBypassed : ""}`}
                  >
                    <span className={`${styles.chipDot} ${styles.chipDotRejected}`} aria-hidden="true" />
                    <span>{item.label}</span>
                    {bypassed && (
                      <span className={styles.chipBypassTag}>+{formatUsd(item.quotedUsd)}</span>
                    )}
                  </button>
                );
              })}

              {VALID_CALLS.map((item) => {
                const selected = selectedChargeId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSelectedChargeId(item.id)}
                    className={`${styles.chargeChip} ${item.desktopClass} ${
                      selected ? styles.chargeChipSelectedValid : ""
                    }`}
                  >
                    <span className={`${styles.chipDot} ${styles.chipDotValid}`} aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              <p className={`${styles.rejectedCountLabel} ${hasLeaks ? styles.rejectedCountWarn : ""}`}>
                {rejectedCount} rejected · {formatUsd(blockedAmount)}
              </p>
            </div>

            {/* Mobile diagram keeping vegent-converge-ribbons.svg aligned and proportions preserved */}
            <div
              className={styles.diagramMobile}
              role="group"
              aria-label="Rejected charges stopped before three valid calls converge into one HSP payment"
            >
              <div className={styles.mobileRejectedGrid}>
                {REJECTED_CALLS.map((item) => {
                  const bypassed = item.ruleKey ? !guardrails[item.ruleKey] : false;
                  const selected = selectedChargeId === item.id;
                  return (
                    <div key={item.id} className={styles.mobileRejectedItem}>
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setSelectedChargeId(item.id)}
                        className={`${styles.mobileChip} ${
                          selected ? styles.chargeChipSelectedRejected : ""
                        } ${bypassed ? styles.chargeChipBypassed : ""}`}
                      >
                        <span
                          className={`${styles.mobileDot} ${styles.chipDotRejected}`}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </button>
                      <svg
                        className={styles.mobileStemSvg}
                        viewBox="0 0 24 44"
                        fill="none"
                        aria-hidden="true"
                      >
                        <line
                          x1="12"
                          y1="2"
                          x2="12"
                          y2="26"
                          className={`${styles.rejectedDashLine} ${
                            !bypassed ? styles.rejectedDashLineAnimated : styles.rejectedDashLineBypassed
                          }`}
                        />
                        <path
                          d="M7.5 32.5 L16.5 41.5 M16.5 32.5 L7.5 41.5"
                          className={`${styles.rejectedStopMark} ${
                            bypassed ? styles.rejectedStopMarkBypassed : ""
                          }`}
                        />
                      </svg>
                    </div>
                  );
                })}
              </div>

              <p className={`${styles.mobileRejectedSummary} ${hasLeaks ? styles.rejectedCountWarn : ""}`}>
                {rejectedCount} rejected · {formatUsd(blockedAmount)}
              </p>

              <div className={styles.mobileValidStage}>
                <img
                  src="/vegent/vegent-converge-ribbons.svg"
                  alt=""
                  width={840}
                  height={460}
                  loading="lazy"
                  className={styles.mobileRibbonsImg}
                />
                {VALID_CALLS.map((item) => {
                  const selected = selectedChargeId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSelectedChargeId(item.id)}
                      className={`${styles.mobileValidChip} ${item.mobileClass ?? ""} ${
                        selected ? styles.chargeChipSelectedValid : ""
                      }`}
                    >
                      <span
                        className={`${styles.mobileDot} ${styles.chipDotValid}`}
                        aria-hidden="true"
                      />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div id="proof" className={styles.settlementAnchor}>
              <div className={`${styles.settlementCard} ${hasLeaks ? styles.settlementCardWarn : ""}`}>
                <div className={styles.settlementLabel}>
                  <span
                    className={`${styles.settlementDot} ${hasLeaks ? styles.settlementDotWarn : ""}`}
                    aria-hidden="true"
                  />
                  <span>One HSP payment</span>
                </div>
                <span className={styles.settlementDivider} aria-hidden="true" />
                <div
                  className={`${styles.settlementAmount} ${hasLeaks ? styles.settlementAmountWarn : ""}`}
                  aria-live="polite"
                >
                  {formatUsd(displayNetUsd)}
                </div>
                <span className={styles.settlementDivider} aria-hidden="true" />
                <div className={styles.settlementCount}>
                  {approvedCount} charges {hasLeaks ? "paid" : "approved"}
                </div>
              </div>

              <div className={styles.proofRow}>
                <span className={styles.proofMeta}>HSP QA settlement</span>
                <span className={styles.proofSep} aria-hidden="true" />
                <Link href="/batch/marketdata-batch-038" className={styles.proofLink}>
                  <span>HSK Mainnet proof</span>
                  <ArrowUpRight className={styles.proofArrow} strokeWidth={2} aria-hidden="true" />
                </Link>
              </div>

              {/* Interactive Deterministic Audit Lab: click any chip or toggle rules to see live savings */}
              <div className={styles.interactiveLab} aria-label="Interactive batch guardrail simulator">
                <div className={styles.labTopBar}>
                  <p className={styles.labPrompt}>
                    Test guardrails live — click any charge above or toggle a rule:
                  </p>
                  <div className={styles.guardrailGroup}>
                    {GUARDRAIL_CONTROLS.map((ctrl) => {
                      const active = guardrails[ctrl.key];
                      return (
                        <button
                          key={ctrl.key}
                          type="button"
                          role="switch"
                          aria-checked={active}
                          onClick={() => toggleGuardrail(ctrl.key, ctrl.chipId)}
                          className={`${styles.guardrailToggle} ${
                            active ? styles.guardrailToggleOn : styles.guardrailToggleOff
                          }`}
                        >
                          <span
                            className={`${styles.switchTrack} ${active ? styles.switchTrackOn : ""}`}
                            aria-hidden="true"
                          >
                            <span
                              className={`${styles.switchThumb} ${active ? styles.switchThumbOn : ""}`}
                            />
                          </span>
                          <span>{ctrl.label}</span>
                        </button>
                      );
                    })}
                    {hasLeaks && (
                      <button
                        type="button"
                        onClick={resetGuardrails}
                        className={styles.resetBtn}
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                <div className={styles.inspectorBody} aria-live="polite">
                  <span
                    className={`${styles.verdictPill} ${
                      selectedCharge.kind === "valid"
                        ? styles.verdictApproved
                        : isSelectedBypassed
                          ? styles.verdictLeaked
                          : styles.verdictBlocked
                    }`}
                  >
                    {selectedCharge.kind === "valid"
                      ? "Approved"
                      : isSelectedBypassed
                        ? "Leaked"
                        : "Blocked"}
                  </span>

                  <div className={styles.inspectorCopy}>
                    <p className={styles.inspectorMeta}>
                      <strong>{selectedCharge.label}</strong>
                      <span className={styles.inspectorCode}>{selectedCharge.requestId}</span>
                      <span>{selectedCharge.tool}</span>
                    </p>
                    <p className={styles.inspectorReason}>
                      {isSelectedBypassed && selectedCharge.bypassedReason
                        ? selectedCharge.bypassedReason
                        : selectedCharge.reason}
                    </p>
                  </div>

                  <div className={styles.inspectorDelta}>
                    <span className={styles.inspectorPrice}>
                      {formatUsd(selectedCharge.quotedUsd)}
                    </span>
                    <span className={styles.inspectorImpact}>
                      {selectedCharge.kind === "valid"
                        ? "Included in batch"
                        : isSelectedBypassed
                          ? "Overcharge paid"
                          : "Saved before pay"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Contextual 3-Stage Deterministic Settlement Breakdown (scrolls cleanly down & reverses up) */}
        <section className={styles.contextSection} aria-labelledby="flow-heading">
          <div className={styles.contextInner}>
            <div className={`${styles.contextHeader} ${styles.scrollBand}`} data-scroll-animate="true">
              <h2 id="flow-heading" className={styles.contextHeading}>
                Deterministic audit between A2A calls and on-chain USDC.
              </h2>
              <p className={styles.contextLead}>
                Batching specialist agent calls removes per-request signing friction. Vegent inspects
                every line item in code before signing a single HSP settlement.
              </p>
            </div>

            <div className={styles.flowGrid}>
              <article className={`${styles.flowStep} ${styles.scrollCard}`} data-scroll-animate="true">
                <div>
                  <div className={styles.stepTop}>
                    <span className={styles.stepTag}>01 · Session calls</span>
                    <span className={styles.stepRole}>A2A Metering</span>
                  </div>
                  <h3 className={styles.stepTitle}>Specialist agents submit one batch bill</h3>
                  <p className={styles.stepBody}>
                    Vegent hires live receiving agents like MarketData Agent or Web Research Agent
                    across a session and collects all call receipts into one batch invoice.
                  </p>
                </div>

                <div className={styles.microPanel} aria-label="Example batch invoice summary">
                  <div className={styles.microRow}>
                    <span className={styles.microMono}>MarketData Agent</span>
                    <span className={styles.microMuted}>10 calls</span>
                  </div>
                  <div className={styles.microRow}>
                    <span className={styles.microMuted}>Raw batch total</span>
                    <strong>$0.14 USDC</strong>
                  </div>
                  <div className={styles.microRow}>
                    <span className={styles.microMuted}>Per-call signing</span>
                    <span className={styles.microOk}>0 extra prompts</span>
                  </div>
                </div>
              </article>

              <article className={`${styles.flowStep} ${styles.scrollCard}`} data-scroll-animate="true">
                <div>
                  <div className={styles.stepTop}>
                    <span className={styles.stepTag}>02 · Code gate</span>
                    <span className={styles.stepRole}>Zero LLM guessing</span>
                  </div>
                  <h3 className={styles.stepTitle}>Guardrails strip bad charges before signing</h3>
                  <p className={styles.stepBody}>
                    An LLM routes operator intent, while deterministic code rejects broken schemas,
                    duplicate retry IDs, and quoted prices above your configured cap.
                  </p>
                </div>

                <div className={styles.microPanel} aria-label="Deterministic audit ratio">
                  <div className={styles.auditRatioTrack} aria-hidden="true">
                    <div className={styles.auditRatioClean} />
                  </div>
                  <div className={styles.microRow}>
                    <span className={styles.microOk}>7 accepted · $0.07</span>
                    <span className={styles.microFlag}>3 rejected · $0.07</span>
                  </div>
                  <div className={styles.microRow}>
                    <span className={styles.microMuted}>Anomalies &gt; 20%</span>
                    <span className={styles.microMuted}>Hold for approval</span>
                  </div>
                </div>
              </article>

              <article className={`${styles.flowStep} ${styles.scrollCard}`} data-scroll-animate="true">
                <div>
                  <div className={styles.stepTop}>
                    <span className={styles.stepTag}>03 · Settlement</span>
                    <span className={styles.stepRole}>HSP + Chain 177</span>
                  </div>
                  <h3 className={styles.stepTitle}>One HSP payout, immutable Mainnet proof</h3>
                  <p className={styles.stepBody}>
                    Clean calls settle once via EIP-3009 on HSP QA, and VegentBatchLedger records the
                    batch hash on HSK Chain Mainnet to block double-close replays.
                  </p>
                </div>

                <div className={styles.microPanel}>
                  <div className={styles.microRow}>
                    <span className={styles.microMuted}>HSP Rail</span>
                    <span className={styles.microMono}>payment-safe</span>
                  </div>
                  <div className={styles.microRow}>
                    <span className={styles.microMuted}>HSK Mainnet (177)</span>
                    <span className={styles.microOk}>Anti-double-close</span>
                  </div>
                  <Link href="/batch/marketdata-batch-038" className={styles.stepProofLink}>
                    <span>Inspect batch #038 receipts</span>
                    <ArrowUpRight className={styles.proofArrow} strokeWidth={2} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            </div>
          </div>
        </section>
      </main>

      <footer className={styles.footerBand}>
        <CobaltFieldCanvas variant="footer" paused={motionPaused} />

        <div className={styles.footerLayer}>
          <section className={styles.closingCta} aria-labelledby="closing-heading">
            <h2 id="closing-heading" className={styles.closingTitle}>
              See what your agent would pay.
            </h2>
            <Link href="/agent" className={styles.primaryCta}>
              <span>Try Live Audit</span>
              <ArrowRight className={styles.ctaArrow} strokeWidth={2} aria-hidden="true" />
            </Link>
          </section>

          <div className={styles.footerBar}>
            <div className={styles.footerInner}>
              <Link href="/" className={styles.brandLink} aria-label="Vegent home">
                <img
                  src="/vegent/vegent-logo.png"
                  alt=""
                  width={28}
                  height={28}
                  loading="lazy"
                  className={`${styles.brandMark} ${styles.footerMark}`}
                />
                <span className={`${styles.brandName} ${styles.footerBrandName}`}>Vegent</span>
              </Link>

              <div className={styles.footerLinks}>
                <a href="#how-it-works" className={styles.footerLink}>
                  How it works
                </a>
                <a href="#proof" className={styles.footerLink}>
                  Proof
                </a>
                <button
                  type="button"
                  onClick={() => setMotionPaused((prev) => !prev)}
                  className={styles.motionControlBtn}
                >
                  {motionPaused ? (
                    <>
                      <Play size={13} strokeWidth={2.2} aria-hidden="true" />
                      <span>Play motion</span>
                    </>
                  ) : (
                    <>
                      <Pause size={13} strokeWidth={2.2} aria-hidden="true" />
                      <span>Pause motion</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
