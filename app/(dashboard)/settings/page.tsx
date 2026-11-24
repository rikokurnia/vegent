import type { Metadata } from "next";
import { connection } from "next/server";
import { DashboardSettings } from "./settings";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await connection();
  const address = process.env.VEGENT_AGENT_WALLET_ADDRESS?.trim();

  return <DashboardSettings wallet={address && /^0x[\da-f]{40}$/i.test(address) ? address : undefined} />;
}
