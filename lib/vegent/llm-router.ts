import type { Policy, Provider } from "@/app/(dashboard)/agent/agent-data";

export type IntentKind = "execute_task" | "reconcile_last" | "qa";

export interface RoutedIntent {
  intent: IntentKind;
  replyText: string;
  modelUsed: string;
}

function fallbackIntentRoute(message: string, provider: Provider, policy: Policy): RoutedIntent {
  const lower = message.toLowerCase();

  if (
    /\b(reconcile|approve|settle last|settle pending|confirm last|last session)\b/.test(lower)
  ) {
    return {
      intent: "reconcile_last",
      replyText: "Checking the latest pending batch for settlement.",
      modelUsed: "deterministic-fallback",
    };
  }

  const isTaskPrompt =
    /\b(pull|fetch|get|track|check|price|prices|spread|btc|eth|hsk|research|search|summarize|extract|url|http|audit|disputed|batch|run|execute|settle)\b/.test(
      lower
    );

  if (isTaskPrompt) {
    return {
      intent: "execute_task",
      replyText:
        provider === "marketdata"
          ? "Requesting live market quotes and auditing the batch bill."
          : "Fetching live web sources and auditing the research batch.",
      modelUsed: "deterministic-fallback",
    };
  }

  return {
    intent: "qa",
    replyText: `Vegent enforces 4 deterministic guardrails before paying ${
      provider === "marketdata" ? "MarketData Agent" : "Web Research Agent"
    }: Max Unit Price ($${policy.maxUnitPrice} ${policy.maxUnitPriceEnabled ? "ON" : "OFF"}), Strict Schema Check (${
      policy.strictSchema ? "ON" : "OFF"
    }), Deduplicate Retries (${policy.deduplicate ? "ON" : "OFF"}), and Auto-Settle Limit ($${
      policy.autoSettleLimit
    }, holds if >20% errors). Ask me to pull live prices, run a research brief, or toggle Test Faults to simulate a disputed batch.`,
    modelUsed: "deterministic-fallback",
  };
}

function buildRouterSystemPrompt(provider: Provider, policy: Policy): string {
  return `You are Vegent, an autonomous A2A Payment Agent that hires ${
    provider === "marketdata" ? "MarketData Agent" : "Web Research Agent"
  }, audits batch bills deterministically, settles via HSP (EIP-3009), and records proof on HashKey Chain Mainnet (Chain ID 177).

Current active guardrails:
- Max Unit Price: $${policy.maxUnitPrice} (${policy.maxUnitPriceEnabled ? "ON" : "OFF"})
- Strict Schema Check: ${policy.strictSchema ? "ON" : "OFF"}
- Deduplicate Retries: ${policy.deduplicate ? "ON" : "OFF"}
- Auto-Settle Limit: $${policy.autoSettleLimit} (${policy.autoSettleEnabled ? "ON" : "OFF"}, holds if >20% errors)

Classify the user message into EXACTLY ONE JSON object:
{
  "intent": "execute_task" | "reconcile_last" | "qa",
  "replyText": "concise 1-2 sentence response"
}

Rules:
- Use "reconcile_last" if the user asks to reconcile, approve, or settle the last session or pending batch.
- Use "execute_task" if the user asks to fetch/pull/track prices, spreads, research URLs/topics, run a batch, or test a disputed batch.
- Use "qa" for general questions, greetings, explanations of how Vegent/guardrails/HSP/HSK work, or policy discussions.
- Return ONLY valid JSON with keys "intent" and "replyText".`;
}

function parseRouterJson(raw: string): { intent: IntentKind; replyText: string } | null {
  try {
    const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const parsed = JSON.parse(cleaned) as { intent?: string; replyText?: string };
    if (
      (parsed.intent === "execute_task" ||
        parsed.intent === "reconcile_last" ||
        parsed.intent === "qa") &&
      typeof parsed.replyText === "string" &&
      parsed.replyText.trim().length > 0
    ) {
      return { intent: parsed.intent, replyText: parsed.replyText.trim() };
    }
  } catch {
    // ignore parse error
  }
  return null;
}

export async function routeAgentChat(
  message: string,
  provider: Provider,
  policy: Policy
): Promise<RoutedIntent> {
  const systemPrompt = buildRouterSystemPrompt(provider, policy);
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          geminiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: message }] }],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 256,
              responseMimeType: "application/json",
            },
          }),
          signal: AbortSignal.timeout(6500),
        }
      );

      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          const parsed = parseRouterJson(text);
          if (parsed) return { ...parsed, modelUsed: "gemini-2.5-flash" };
        }
      }
    } catch {
      // Fall through to DeepSeek or deterministic fallback
    }
  }

  const deepseekKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (deepseekKey) {
    try {
      const res = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${deepseekKey}`,
        },
        body: JSON.stringify({
          model: "deepseek-chat",
          temperature: 0.1,
          max_tokens: 256,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: message },
          ],
        }),
        signal: AbortSignal.timeout(6500),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content;
        if (text) {
          const parsed = parseRouterJson(text);
          if (parsed) return { ...parsed, modelUsed: "deepseek-chat" };
        }
      }
    } catch {
      // Fall through to deterministic fallback
    }
  }

  return fallbackIntentRoute(message, provider, policy);
}
