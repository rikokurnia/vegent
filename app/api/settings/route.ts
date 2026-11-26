import { NextResponse } from "next/server";
import { getAgentSigner, getLedgerContractAddress, HSK_MAINNET_CHAIN_ID } from "@/lib/vegent/config";
import { probeHspMcpHealth } from "@/lib/vegent/hsp-client";

export const dynamic = "force-dynamic";

export async function GET() {
  const { displayAddress, hasConfiguredPrivateKey } = getAgentSigner();
  const contractAddress = getLedgerContractAddress();
  const hsp = await probeHspMcpHealth();

  return NextResponse.json({
    walletAddress: displayAddress,
    hasConfiguredPrivateKey,
    ledgerContractAddress: contractAddress ?? null,
    chainId: HSK_MAINNET_CHAIN_ID,
    hsp,
  });
}
