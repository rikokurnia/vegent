"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { defaultPolicy, moneyFormat, policyStorageKey, readPolicy, type Policy } from "./agent-data";
import styles from "./agent.module.css";

type AmountField = "maxUnitPrice" | "autoSettleLimit";
type ToggleField = "maxUnitPriceEnabled" | "strictSchema" | "deduplicate" | "autoSettleEnabled";

const rules = [
  { name: "Max Unit Price", toggle: "maxUnitPriceEnabled", amount: "maxUnitPrice" },
  { name: "Strict Schema Check", toggle: "strictSchema" },
  { name: "Deduplicate Retries", toggle: "deduplicate" },
  { name: "Auto-Settle Limit", toggle: "autoSettleEnabled", amount: "autoSettleLimit" },
] satisfies { name: string; toggle: ToggleField; amount?: AmountField }[];

export function Switch({
  checked,
  onChange,
  children,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      className={styles.switch}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span className={styles.switchTrack} aria-hidden="true" />
      <span className="sr-only">{children}</span>
    </button>
  );
}

export function Guardrails({ onSave }: { onSave: (policy: Policy) => void }) {
  const [draft, setDraft] = useState(defaultPolicy);
  const [error, setError] = useState<AmountField>();
  const [status, setStatus] = useState("");

  useEffect(() => {
    try {
      const saved = readPolicy(localStorage.getItem(policyStorageKey));
      setDraft(saved);
      onSave(saved);
    } catch {
      // Defaults remain usable if browser storage is blocked or corrupted.
    }
  }, [onSave]);

  function update<Field extends keyof Policy>(field: Field, value: Policy[Field]) {
    setDraft((current) => ({ ...current, [field]: value }));
    setStatus("");
    if (field === error) setError(undefined);
  }

  function savePolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields: AmountField[] = ["maxUnitPrice", "autoSettleLimit"];
    const invalid = fields.find((field) => !moneyFormat.test(draft[field]));
    if (invalid) {
      setError(invalid);
      event.currentTarget.querySelector<HTMLInputElement>(`#${invalid}`)?.focus();
      return;
    }

    const policy: Policy = {
      ...draft,
      maxUnitPrice: Number(draft.maxUnitPrice).toFixed(2),
      autoSettleLimit: Number(draft.autoSettleLimit).toFixed(2),
    };

    try {
      localStorage.setItem(policyStorageKey, JSON.stringify(policy));
      setStatus("Policy saved");
    } catch {
      setStatus("Policy applied for this visit. Browser storage is unavailable.");
    }
    setDraft(policy);
    onSave(policy);
  }

  return (
    <section className={styles.policy} aria-labelledby="guardrails-heading">
      <h2 id="guardrails-heading">Guardrails &amp; Automation Rules</h2>
      <form className={styles.policyForm} onSubmit={savePolicy}>
        <div>
          {rules.map(({ name, toggle, amount }) => (
            <div key={toggle} className={styles.rule}>
              {amount ? (
                <>
                  <label htmlFor={amount}>{name}</label>
                  <div className={styles.amount}>
                    <span aria-hidden="true">$</span>
                    <input
                      id={amount}
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      maxLength={11}
                      value={draft[amount]}
                      aria-invalid={error === amount ? true : undefined}
                      aria-describedby={error === amount ? `${amount}-error` : undefined}
                      onChange={(event) => update(amount, event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                        event.preventDefault();
                        const cents = Math.round((Number(draft[amount]) || 0) * 100);
                        const next = Math.min(9_999_999_999, Math.max(0, cents + (event.key === "ArrowUp" ? 1 : -1)));
                        update(amount, (next / 100).toFixed(2));
                      }}
                    />
                  </div>
                </>
              ) : <span>{name}</span>}
              <Switch checked={draft[toggle]} onChange={(value) => update(toggle, value)}>
                {amount ? `Enable ${name}` : name}
              </Switch>
              {amount && error === amount && (
                <p id={`${amount}-error`} className={styles.fieldError}>
                  Enter a dollar amount with up to two decimal places.
                </p>
              )}
            </div>
          ))}
        </div>
        <div className={styles.policyActions}>
          <button className={styles.saveButton} type="submit">Save policy</button>
          <p role="status" className={styles.saveStatus}>{status}</p>
        </div>
      </form>
    </section>
  );
}
