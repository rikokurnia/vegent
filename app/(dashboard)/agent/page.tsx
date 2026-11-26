import type { Metadata } from "next";
import { AgentWorkspace } from "./agent-workspace";

export const metadata: Metadata = { title: "Agent" };

export default async function AgentPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string | string[] }>;
}) {
  const { preview } = await searchParams;

  return (
    <AgentWorkspace
      key={preview === "settlement" ? "preview" : "live"}
      previewSettlement={preview === "settlement"}
      endpoint={process.env.VEGENT_AGENT_API || "/api/agent"}
    />
  );
}
