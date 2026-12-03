import dns from "node:dns";
import type { NextConfig } from "next";

// Prefer IPv4 DNS results so outbound requests to IPv4-allowlisted endpoints never fail over IPv6.
dns.setDefaultResultOrder("ipv4first");

const config: NextConfig = {
  turbopack: { root: process.cwd() },
  outputFileTracingRoot: process.cwd(),
  outputFileTracingIncludes: { "/*": ["./data/vegent-store.json"] },
};

export default config;
