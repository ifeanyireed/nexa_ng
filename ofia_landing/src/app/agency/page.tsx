import type { Metadata } from "next";
import { AgencyPageClient } from "@/components/agency/AgencyPageClient";

export const metadata: Metadata = {
  title: "Ofia Agency & Managed Services | Done-For-You Commerce, ERP & AI",
  description:
    "Launch your digital storefront, social commerce DM-to-Order engine, multi-branch ERP/POS, and Voice AI sales team in 10 days—built and managed by Ofia specialists.",
  alternates: {
    canonical: "https://www.ofia.ng/agency",
  },
  openGraph: {
    title: "Ofia Agency & Managed Services | Done-For-You Commerce, ERP & AI",
    description:
      "Done-for-you implementation sprints and monthly growth retainers powered by Ofia's unified Business Operating System.",
    url: "https://www.ofia.ng/agency",
    siteName: "Ofia",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Ofia Agency & Managed Services",
    description:
      "Go live in 10 days with Done-For-You storefront, ERP, POS, social commerce, and AI Voice deployment.",
  },
};

export default function AgencyPage() {
  return <AgencyPageClient />;
}
