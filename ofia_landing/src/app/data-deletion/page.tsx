import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "User Data Deletion Instructions | Ofia",
  description:
    "Step-by-step instructions to revoke Meta / WhatsApp permissions and permanently delete your personal or workspace data from Ofia.",
  alternates: {
    canonical: "https://ofia.ng/data-deletion",
  },
};

export default function DataDeletionPage() {
  return (
    <main className="bg-[var(--nexa-bg-base)] min-h-screen pt-32 pb-24">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <header className="mb-12 pb-8 border-b border-[var(--nexa-border)]">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-nexa-brand mb-3">
            Meta &amp; NDPA Compliance
          </p>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 mb-3">
            User Data Deletion Instructions
          </h1>
          <p className="text-sm text-nexa-text-secondary">
            Last updated: December 30, 2026
          </p>
        </header>

        <div className="space-y-8 text-sm sm:text-base text-slate-700 leading-relaxed">
          <p>
            Ofia Technologies Ltd respects your right to control and delete your personal data, including any data accessed through Meta Platforms (WhatsApp Business Cloud API, Facebook Login, or Instagram integrations). Choose any of the methods below to disconnect integrations or request permanent deletion.
          </p>

          <section className="p-6 rounded-2xl bg-white border border-[var(--nexa-border)] space-y-3">
            <h2 className="text-xl font-bold text-slate-900">
              Option 1: Disconnect Inside Ofia ERP
            </h2>
            <ol className="list-decimal pl-6 space-y-2">
              <li>Sign in to your Ofia ERP workspace as an Administrator.</li>
              <li>
                For WhatsApp reminders, go to{" "}
                <strong>CRM &amp; Marketing → Sales Calendar → WhatsApp Setup</strong>, disable automated reminders, and clear your stored Phone Number ID / Access Token.
              </li>
              <li>
                For Facebook/Instagram/Social integrations, go to{" "}
                <strong>Social Media Manager → Connected Accounts</strong> and disconnect the desired channel to revoke and remove its encrypted OAuth token.
              </li>
            </ol>
          </section>

          <section className="p-6 rounded-2xl bg-white border border-[var(--nexa-border)] space-y-3">
            <h2 className="text-xl font-bold text-slate-900">
              Option 2: Remove Ofia from Your Facebook Account
            </h2>
            <ol className="list-decimal pl-6 space-y-2">
              <li>Open Facebook and navigate to <strong>Settings &amp; Privacy → Settings</strong>.</li>
              <li>Select <strong>Business Integrations</strong> (or <strong>Apps and Websites</strong>).</li>
              <li>Locate <strong>Ofia</strong> (or <strong>Ofia ERP</strong>) in the list of active integrations.</li>
              <li>Click <strong>Remove</strong> and confirm removal. Meta will immediately invalidate Ofia&apos;s access tokens.</li>
            </ol>
          </section>

          <section className="p-6 rounded-2xl bg-white border border-[var(--nexa-border)] space-y-3">
            <h2 className="text-xl font-bold text-slate-900">
              Option 3: Request Full Permanent Data Deletion
            </h2>
            <p>
              To request permanent deletion of your user account, WhatsApp/Meta integration tokens, calendar reminder logs, or an entire tenant workspace, send an email to{" "}
              <a href="mailto:privacy@ofia.ng?subject=Data%20Deletion%20Request" className="text-nexa-brand font-semibold hover:underline">
                privacy@ofia.ng
              </a>{" "}
              with the subject line <strong>&ldquo;Data Deletion Request&rdquo;</strong> and include:
            </p>
            <ul className="list-disc pl-6 space-y-1.5">
              <li>Your full name and registered email address.</li>
              <li>Your WhatsApp phone number (if requesting deletion of WhatsApp reminder data).</li>
              <li>Your workspace/company slug (if applicable).</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900">What Gets Deleted &amp; Timeline</h2>
            <ul className="list-disc pl-6 space-y-2">
              <li>
                <strong>Scope:</strong> Your user profile, encrypted Meta/WhatsApp OAuth tokens, CRM calendar reminder logs, and linked messaging metadata associated with the request.
              </li>
              <li>
                <strong>SLA:</strong> Requests are acknowledged within <strong>48 hours</strong> and permanently deleted within <strong>30 days</strong>, after which we send a written confirmation.
              </li>
              <li>
                <strong>Legal Exceptions:</strong> Certain financial, tax, or statutory accounting records may be retained strictly as required by Nigerian law (such as FIRS retention requirements) and are locked from operational use.
              </li>
            </ul>
          </section>

          <div className="pt-6 border-t border-[var(--nexa-border)] flex flex-wrap gap-4 text-sm">
            <Link href="/privacy" className="text-nexa-brand font-semibold hover:underline">
              Read our Privacy Policy
            </Link>
            <Link href="/terms" className="text-nexa-brand font-semibold hover:underline">
              Read our Terms of Service
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
