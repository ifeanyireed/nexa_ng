import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy | Ofia",
  description:
    "How Ofia Technologies Ltd collects, uses, protects, and deletes personal and business data across Ofia ERP, Storefronts, WhatsApp Business Cloud API, and Meta integrations.",
  alternates: {
    canonical: "https://ofia.ng/privacy",
  },
};

export default function PrivacyPolicyPage() {
  return (
    <main className="bg-[var(--nexa-bg-base)] min-h-screen pt-32 pb-24">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <header className="mb-12 pb-8 border-b border-[var(--nexa-border)]">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-nexa-brand mb-3">
            Legal &amp; Data Protection
          </p>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 mb-3">
            Privacy Policy
          </h1>
          <p className="text-sm text-nexa-text-secondary">
            Last updated: December 30, 2026
          </p>
        </header>

        <div className="space-y-10 text-sm sm:text-base text-slate-700 leading-relaxed">
          <section className="space-y-3">
            <h2 className="text-2xl font-bold text-slate-900">1. Introduction</h2>
            <p>
              Ofia Technologies Ltd (&ldquo;Ofia&rdquo;, &ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;us&rdquo;) is committed to protecting the privacy and security of your personal and business information. This Privacy Policy explains how we collect, use, store, disclose, and delete information when you visit <strong>ofia.ng</strong> or use any Ofia application, including Ofia ERP, Storefronts, Ofia Compass, Mobility, Dispatch, Social Media Manager, and Voice AI.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold text-slate-900">2. Information We Collect</h2>
            <p>We collect information necessary to operate and secure your workspace:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>
                <strong>Account &amp; Profile Information:</strong> Name, email address, phone number, role, department, and authentication credentials.
              </li>
              <li>
                <strong>Business &amp; Workspace Data:</strong> Company name, workspace slug, products, services, orders, CRM leads/deals, calendar activities, invoices, and operational records entered by your organization.
              </li>
              <li>
                <strong>Connected Integration Metadata:</strong> OAuth tokens, Phone Number IDs, WhatsApp Business Account (WABA) IDs, page/account identifiers, and webhook delivery statuses authorized by workspace administrators.
              </li>
              <li>
                <strong>Technical &amp; Usage Logs:</strong> Browser type, IP address, timestamps, and security/audit logs used to protect accounts and diagnose issues.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold text-slate-900">3. How We Use Your Information</h2>
            <ul className="list-disc pl-6 space-y-2">
              <li>Provide, operate, and maintain your isolated business workspace and requested features.</li>
              <li>Send authorized notifications, CRM sales calendar reminders, and transactional messages via In-App alerts, Email (SMTP), or WhatsApp Business Cloud API.</li>
              <li>Process payments, escrow releases, and billing through configured payment providers (such as Paystack or Nomba).</li>
              <li>Maintain audit trails, enforce role-based access control (RBAC), and prevent fraud or unauthorized access.</li>
              <li>Provide customer support and comply with applicable Nigerian and international legal obligations.</li>
            </ul>
          </section>

          <section className="space-y-3 p-6 rounded-2xl bg-white border border-[var(--nexa-border)]">
            <h2 className="text-2xl font-bold text-slate-900">
              4. Meta Platforms, WhatsApp Business Cloud API &amp; Social Integrations
            </h2>
            <p>
              Ofia integrates with Meta Platforms (including WhatsApp Business Cloud API, Facebook, and Instagram) when enabled by a workspace administrator or platform configuration.
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>
                <strong>Purpose Limitation:</strong> Data accessed via Meta APIs is used strictly to deliver user-authorized functionality such as CRM sales reminders, scheduled social publishing, catalog sync, unified inbox replies, and delivery status tracking.
              </li>
              <li>
                <strong>Encrypted Token Vault:</strong> Access tokens and integration credentials are encrypted at rest (AES-256-GCM) inside each tenant&apos;s isolated database environment and are never exposed to client browsers.
              </li>
              <li>
                <strong>No Data Sale or Ad Targeting:</strong> Ofia does <strong>not</strong> sell, rent, or use Meta or WhatsApp user data for third-party advertising, profiling, or unrelated AI model training.
              </li>
              <li>
                <strong>Revocation &amp; Deletion:</strong> Administrators may revoke Meta permissions and delete stored tokens at any time from Ofia ERP or Facebook Business Integrations settings.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold text-slate-900">5. Database-Per-Tenant Security &amp; Retention</h2>
            <p>
              Ofia enforces strict database-per-tenant isolation: each organization&apos;s operational data resides in a dedicated PostgreSQL database with role-based access controls, encrypted transport (TLS), and defense-in-depth tenant scoping.
            </p>
            <p>
              We retain personal and workspace data only for as long as needed to deliver the Services or satisfy statutory obligations (such as tax, accounting, and audit retention laws in Nigeria).
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold text-slate-900">6. Data Sharing</h2>
            <p>
              We do not sell personal data. We share information only with: (a) authorized users within your tenant workspace, (b) service providers strictly required to deliver the platform (cloud hosting, databases, media storage, email/SMTP, Meta WhatsApp Cloud API, payment gateways), and (c) regulatory or law-enforcement authorities when legally required.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold text-slate-900">7. Your Rights (NDPA Compliance)</h2>
            <p>
              Under the Nigeria Data Protection Act (NDPA) and applicable privacy laws, you have the right to access, rectify, export, restrict processing of, or request deletion of your personal data. You can view step-by-step removal instructions on our{" "}
              <Link href="/data-deletion" className="text-nexa-brand font-semibold hover:underline">
                User Data Deletion page
              </Link>
              .
            </p>
          </section>

          <section className="space-y-3 pt-4 border-t border-[var(--nexa-border)]">
            <h2 className="text-2xl font-bold text-slate-900">8. Contact Us</h2>
            <p>
              For privacy inquiries, data access requests, or complaints, contact Ofia Technologies Ltd at{" "}
              <a href="mailto:privacy@ofia.ng" className="text-nexa-brand font-semibold hover:underline">
                privacy@ofia.ng
              </a>{" "}
              or{" "}
              <a href="mailto:hello@ofia.ng" className="text-nexa-brand font-semibold hover:underline">
                hello@ofia.ng
              </a>
              , or call{" "}
              <a href="tel:+2348067028859" className="text-nexa-brand font-semibold hover:underline">
                +2348067028859
              </a>
              .
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
