import type { Metadata } from "next";
import { VegentLanding } from "@/components/landing/vegent-landing";

export const metadata: Metadata = {
  title: "Vegent — Catch bad charges before your agent pays",
  description:
    "Vegent audits every receiving agent’s bill and settles only valid calls via HSP.",
};

export default function LandingPage() {
  return <VegentLanding />;
}
