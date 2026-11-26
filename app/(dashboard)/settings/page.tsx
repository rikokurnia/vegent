import type { Metadata } from "next";
import { connection } from "next/server";
import { getAgentSigner } from "@/lib/vegent/config";
import { probeHspMcpHealth } from "@/lib/vegent/hsp-client";
import { DashboardSettings } from "./settings";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await connection();
  const { displayAddress } = getAgentSigner();
  const hsp = await probeHspMcpHealth();

  return <DashboardSettings wallet={displayAddress} hspStatusMessage={hsp.message} />;
}
