import type { Metadata } from "next";
import { BookingScheduler } from "@/components/book/BookingScheduler";

export const metadata: Metadata = {
  title: "Book a Live Demo | Ofia",
  description:
    "Schedule a personalized live walkthrough of Ofia's unified Storefront, Enterprise ERP, POS, Mobility, Logistics, and AI Voice platform.",
  alternates: {
    canonical: "https://www.ofia.ng/book",
  },
  openGraph: {
    title: "Book a Live Demo | Ofia",
    description:
      "Pick a time that works for you. Instant calendar invites for Google Calendar, Outlook, Microsoft 365, and Apple Calendar.",
    url: "https://www.ofia.ng/book",
    siteName: "Ofia",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Book a Live Demo | Ofia",
    description:
      "Schedule a live Ofia platform demo with our solutions team in seconds.",
  },
};

export default function BookDemoPage() {
  return <BookingScheduler />;
}
