"use client";

import { Bell, Check, Copy, Layers3, Radio, Wallet, Waves } from "lucide-react";
import { useState, type FormEvent } from "react";
import { saveDashboardPreferences, useDashboardPreferences } from "@/components/dashboard/preferences";
import styles from "./settings.module.css";

export function DashboardSettings({
  wallet,
  hspStatusMessage,
}: {
  wallet?: string;
  hspStatusMessage?: string;
}) {
  const preferences = useDashboardPreferences();
  const [draft, setDraft] = useState<Partial<typeof preferences>>({});
  const [saveStatus, setSaveStatus] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const values = { ...preferences, ...draft };

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      saveDashboardPreferences(values);
      setDraft({});
      setSaveStatus("Preferences saved.");
    } catch {
      setSaveStatus("Your browser couldn’t save these preferences. Try again with site storage enabled.");
    }
  }

  async function copyWallet() {
    if (!wallet) return;
    try {
      await navigator.clipboard.writeText(wallet);
      setCopyStatus("Address copied.");
    } catch {
      setCopyStatus("Copy failed. Select and copy the address.");
    }
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Settings</h1>
        <p>Manage Vegent’s network details, wallet, and dashboard preferences.</p>
      </header>
      <div className={styles.grid}>
        <section className={styles.networkCard} aria-labelledby="network-settings">
          <header><Layers3 aria-hidden="true" size={24} /><h2 id="network-settings">Network environment</h2></header>
          <dl className={styles.networks}>
            <div><dt>Payments</dt><dd>HSP QA Testnet</dd><span>Test USDC</span></div>
            <div><dt>Proof records</dt><dd>HSK Chain Mainnet</dd><span>Chain ID 177</span></div>
          </dl>
        </section>
        <section className={styles.card} aria-labelledby="wallet-settings">
          <header><Wallet aria-hidden="true" size={23} /><h2 id="wallet-settings">Agent wallet</h2></header>
          <p className={styles.description}>Vegent’s pre-funded payment wallet.</p>
          <div className={styles.address}>
            {wallet ? <code>{wallet}</code> : <span>Wallet address unavailable</span>}
            {wallet && <button type="button" aria-label="Copy wallet address" onClick={copyWallet}><Copy size={17} aria-hidden="true" /></button>}
          </div>
          {wallet ? (
            <p className={styles.feedback} role="status">
              {copyStatus || hspStatusMessage || ""}
            </p>
          ) : (
            <p className={styles.feedback}>The address will appear when the payment wallet is configured.</p>
          )}
        </section>
        <section className={`${styles.card} ${styles.preferenceCard}`} aria-labelledby="dashboard-preferences">
          <header><Radio aria-hidden="true" size={23} /><h2 id="dashboard-preferences">Dashboard preferences</h2></header>
          <form onSubmit={save}>
            <label className={styles.preference}>
              <Bell aria-hidden="true" size={20} />
              <span><strong>Auto-settle notices</strong><small>Show a notice in Agent when a payment settles.</small></span>
              <input type="checkbox" role="switch" checked={values.settlementNotices}
                onChange={(event) => { setDraft({ ...draft, settlementNotices: event.target.checked }); setSaveStatus(""); }} />
            </label>
            <label className={styles.preference}>
              <Waves aria-hidden="true" size={20} />
              <span><strong>Dashboard motion</strong><small>Animate background lines and gradients. Your device’s reduced-motion setting takes priority.</small></span>
              <input type="checkbox" role="switch" checked={values.motion}
                onChange={(event) => { setDraft({ ...draft, motion: event.target.checked }); setSaveStatus(""); }} />
            </label>
            <div className={styles.actions}>
              <button type="submit"><Check size={17} aria-hidden="true" />Save preferences</button>
              <p role="status">{saveStatus}</p>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
