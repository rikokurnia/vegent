"use client";

import {
  ArrowLeftRight, ArrowUp, ChevronDown, CircleCheck, Coins, Globe2, LineChart, TrendingUp, UserRound, X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useDashboardPreferences } from "@/components/dashboard/preferences";
import { saveBatchSnapshot } from "@/lib/vegent/batch-snapshot";
import { VegentMark } from "@/components/dashboard/vegent-mark";
import {
  batchPath, defaultPolicy, previewReply, previewWallet, readReply,
  type Provider, type Reply, type Wallet,
} from "./agent-data";
import { Guardrails, Switch } from "./guardrails";
import { SettlementCard } from "./settlement-card";
import styles from "./agent.module.css";

const providers = {
  "marketdata": {
    name: "MarketData Agent",
    title: "Live market prices",
    description: "Request live prices from MarketData Agent.",
    icon: LineChart,
  },
  "web-research": {
    name: "Web Research Agent",
    title: "Web research",
    description: "Find sources with Web Research Agent.",
    icon: Globe2,
  },
};

const actions = [
  { label: "Pull 10 live price feeds", icon: TrendingUp },
  { label: "Track HSK/USDT spread", icon: ArrowLeftRight },
  { label: "Reconcile & settle last session", icon: Coins },
];

type Request = { message: string; provider: Provider; testFaults: boolean; policy: typeof defaultPolicy };
type Exchange = { request: Request; reply?: Reply; error?: string; preview?: boolean };

const sampleExchange: Exchange = {
  request: {
    message: "Get BTC and ETH prices and run a disputed batch.",
    provider: "marketdata",
    testFaults: true,
    policy: defaultPolicy,
  },
  reply: previewReply,
  preview: true,
};

function WalletCard({ endpoint, refreshKey }: { endpoint?: string; refreshKey: number }) {
  const [wallet, setWallet] = useState<Wallet | null>(endpoint ? null : previewWallet);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    if (!endpoint) return;
    const url = endpoint;
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const data: Partial<Wallet> | null = await response.json();
        if (!data || ![data.balance, data.perPayment, data.perDay].every(
          (value) => typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value),
        )) throw new Error();
        setWallet(data as Wallet);
        setUnavailable(false);
      } catch {
        if (!controller.signal.aborted) setUnavailable(true);
      }
    }

    void load();
    return () => controller.abort();
  }, [endpoint, refreshKey]);

  return (
    <section className={styles.wallet} aria-labelledby="wallet-heading">
      <header className={styles.walletHeader}>
        <VegentMark className={styles.walletMark} />
        <div>
          <h2 id="wallet-heading">Vegent</h2>
          <p>Payment Agent</p>
        </div>
        <span className={styles.network}><i aria-hidden="true" /> HSP QA</span>
      </header>
      <div className={styles.balance} aria-live="polite">
        <strong aria-label={unavailable ? "Balance unavailable" : undefined}>{wallet?.balance ?? "—"}</strong>
        <span>USDC</span>
        {!endpoint && <small>Preview balance</small>}
        {!wallet && <small>{unavailable ? "Unavailable" : "Loading"}</small>}
      </div>
      <dl className={styles.limits}>
        <div><dt>Per payment</dt><dd>{wallet ? `≤ ${wallet.perPayment} USDC` : "—"}</dd></div>
        <div><dt>Per day</dt><dd>{wallet ? `≤ ${wallet.perDay} USDC` : "—"}</dd></div>
      </dl>
    </section>
  );
}

export function AgentWorkspace({
  previewSettlement,
  endpoint,
}: {
  previewSettlement: boolean;
  endpoint?: string;
}) {
  const { settlementNotices } = useDashboardPreferences();
  const [notice, setNotice] = useState<string>();
  const [provider, setProvider] = useState<Provider>("marketdata");
  const [testFaults, setTestFaults] = useState(false);
  const [policy, setPolicy] = useState(defaultPolicy);
  const [draft, setDraft] = useState("");
  const [exchanges, setExchanges] = useState<Exchange[]>(previewSettlement ? [sampleExchange] : []);
  const [pending, setPending] = useState(false);
  const [walletRefreshKey, setWalletRefreshKey] = useState(0);
  const busy = useRef(false);
  const transcript = useRef<HTMLDivElement>(null);
  const { title, description, icon: ProviderIcon } = providers[provider];

  useEffect(() => {
    const log = transcript.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [exchanges, pending]);

  async function send(request: Request) {
    if (busy.current) return;
    busy.current = true;
    const index = exchanges.length;
    setPending(true);
    setExchanges((current) => [...current, { request }]);

    function updateExchange(result: Pick<Exchange, "reply" | "error">) {
      setExchanges((current) => current.map((item, i) => i === index ? { ...item, ...result } : item));
    }

    try {
      if (!endpoint) {
        updateExchange({
          reply: {
            kind: "message",
            text: "The agent service is offline. Connect it to run live tasks and settle batches.",
          },
        });
        return;
      }
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(45_000),
      });
      if (!response.ok) throw new Error("Agent request failed.");
      const reply = readReply(await response.json());
      if (reply.kind !== "message" && reply.audit) saveBatchSnapshot(reply.audit);
      updateExchange({ reply });
      if (reply.kind === "settled") {
        setWalletRefreshKey((k) => k + 1);
        if (settlementNotices) {
          setNotice(`Payment settled · ${reply.settlement.paid} USDC`);
        }
      }
    } catch {
      updateExchange({
        error: "Vegent couldn’t confirm the outcome. Check the batch history before sending another settlement request.",
      });
    } finally {
      setPending(false);
      busy.current = false;
    }
  }

  function sendMessage(message: string) {
    const text = message.trim();
    if (!text || busy.current) return;
    setDraft("");
    void send({ message: text, provider, testFaults, policy });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    sendMessage(draft);
  }

  return (
    <div className={styles.agent}>
      <h1>Agent</h1>
      <div className={styles.workspace}>
        <WalletCard endpoint={endpoint} refreshKey={walletRefreshKey} />
        <section className={styles.chat} aria-label="Agent chat">
          <header className={styles.chatHeader}>
            <p className={styles.chatTitle}>{title}</p>
            <div className={styles.connection}>
              <div className={styles.identity}>
                <VegentMark className={styles.identityMark} />
                <div><strong>Vegent</strong><span>Payment Agent</span></div>
              </div>
              <div className={styles.a2a}><span>A2A</span></div>
              <div className={styles.identity}>
                <i className={styles.providerIcon}><ProviderIcon size={20} aria-hidden="true" /></i>
                <div><strong>{providers[provider].name}</strong><span>Receiving Agent</span></div>
                <ChevronDown className={styles.providerChevron} size={13} aria-hidden="true" />
                <label className="sr-only" htmlFor="provider">Receiving agent</label>
                <select id="provider" value={provider} disabled={pending} onChange={(event) => setProvider(event.target.value as Provider)}>
                  {Object.entries(providers).map(([value, entry]) => <option key={value} value={value}>{entry.name}</option>)}
                </select>
              </div>
            </div>
            <div className={styles.faults}>
              <span aria-hidden="true">Test Faults</span>
              <Switch checked={testFaults} onChange={setTestFaults} disabled={pending}>Test Faults</Switch>
            </div>
          </header>
          <div className={styles.chatBody} data-empty={!exchanges.length}>
            {settlementNotices && notice && (
              <div className={styles.settlementNotice}>
                <p role="status"><CircleCheck size={17} aria-hidden="true" />{notice}</p>
                <button type="button" aria-label="Dismiss settlement notice" onClick={() => setNotice(undefined)}>
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            )}
            {!exchanges.length ? (
              <div className={styles.welcome}>
                <div className={styles.flight} aria-hidden="true">
                  <span /><span /><span />
                  <VegentMark className={styles.flightMark} />
                </div>
                <h2>What should Vegent do?</h2>
                <p>{description}</p>
              </div>
            ) : (
              <div className={styles.transcript} role="log" aria-label="Conversation" ref={transcript}>
                {exchanges.map(({ request, reply, error, preview }, index) => (
                  <div className={styles.exchange} key={index}>
                    <div className={styles.userLine}>
                      <p>{request.message}</p>
                      <span className={styles.avatar}><UserRound size={19} aria-hidden="true" /></span>
                    </div>
                    <div className={styles.agentLine}>
                      <span className={styles.avatar}><VegentMark /></span>
                      <div className={styles.bubble}>
                        {reply ? (
                          <>
                            <p>{reply.text}</p>
                            {reply.output && <p className={styles.output}>{reply.output}</p>}
                            {reply.kind === "settled" && <SettlementCard result={reply.settlement} preview={preview} />}
                            {reply.kind === "held" && <Link className={styles.reviewLink} href={batchPath(reply.batchId)}>Review batch</Link>}
                            {!endpoint && !preview && reply.kind === "message" && (
                              <Link className={styles.reviewLink} href="/agent?preview=settlement">Preview a settlement</Link>
                            )}
                          </>
                        ) : error ? (
                          <>
                            <p>{error}</p>
                            <Link className={styles.reviewLink} href="/batch">Check batch history</Link>
                          </>
                        ) : <p className={styles.loading}>Waiting for Vegent<span aria-hidden="true">…</span></p>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {provider === "marketdata" && (
              <div className={styles.quickActions} aria-label="MarketData quick actions">
                {actions.map(({ label, icon: Icon }) => (
                  <button key={label} type="button" onClick={() => sendMessage(label)} disabled={pending}>
                    <Icon size={21} aria-hidden="true" />{label}
                  </button>
                ))}
              </div>
            )}
            <form className={styles.composer} onSubmit={submit} aria-busy={pending}>
              <label className="sr-only" htmlFor="agent-message">Message Vegent</label>
              <input id="agent-message" autoComplete="off" value={draft} maxLength={4000}
                placeholder="Message Vegent…" onChange={(event) => setDraft(event.target.value)} />
              <button type="submit" aria-label="Send message" disabled={pending || !draft.trim()}>
                <ArrowUp size={24} strokeWidth={2.5} aria-hidden="true" />
              </button>
            </form>
          </div>
        </section>
        <Guardrails onSave={setPolicy} />
      </div>
    </div>
  );
}
