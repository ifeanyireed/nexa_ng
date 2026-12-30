import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service | Ofia",
  description:
    "Terms and conditions governing use of the Ofia multi-tenant business operating system, Storefronts, ERP, Social Media Manager, Voice AI, and third-party integrations.",
  alternates: {
    canonical: "https://ofia.ng/terms",
  },
};

export default function TermsOfServicePage() {
  return (
    <main className="bg-[var(--nexa-bg-base)] min-h-screen pt-32 pb-24">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <header className="mb-12 pb-8 border-b border-[var(--nexa-border)]">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-nexa-brand mb-3">
            Legal &amp; Agreements
          </p>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 mb-3">
            Terms of Service
          </h1>
          <p className="text-sm text-nexa-text-secondary">
            Last updated: December 30, 2026
          </p>
        </header>

        <div className="space-y-10 text-sm sm:text-base text-slate-700 leading-relaxed">
          <section className="space-y-3">
            <h2 className="text-2xl font-bold text-slate-900">1. Agreement to Terms</h2>
            <p>
              By accessing or using <strong>ofia.ng</strong> or any software, mobile application, or service provided by Ofia Technologies Ltd (&ldquo;Ofia&rdquo;, &ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;us&rdquo;), you agree to be bound by these Terms of Service and our{" "}
              <Link href="/privacy" className="text-nexa-brand font-semibold hover:underline">
                Privacy Policy
              </Link>
              . If you are accepting these terms on behalf of a business or organization, you represent that you have authority to bind that entity.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold text-slate-900">2. Platform Services</h2>
            <p>
              Ofia provides a multi-tenant business operating system including industry storefronts, POS &amp; inventory management, enterprise ERP (Accounting, HR, Strategy &amp; Operations, Workforce OS, AEC Practice Manager), CRM &amp; Marketing, Social Media Manager, Multi-Agent Voice AI, Mobility, and Dispatch services.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold text-slate-900">3. Account &amp; Tenant Governance</h2>
            <ul className="list-disc pl-6 space-y-2">
              <li>Workspace administrators are responsible for managing staff accounts, role-based permissions, and maintaining the confidentiality of login credentials and API keys.</li>
              <li>You must provide accurate business and contact information and notify us promptly of any suspected unauthorized access.</li>
              <li>You remain the owner of the business data you upload to your isolated tenant database.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold text-slate-900">
              4. Third-Party Integrations &amp; Messaging Compliance
            </h2>
            <p>
              When you connect third-party services—including Meta Platforms (WhatsApp Business Cloud API, Facebook, Instagram), email/SMTP providers, or payment processors (Paystack, Nomba)—you agree to comply with their respective terms and acceptable-use policies.
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>
                <strong>WhatsApp &amp; Messaging Consent:</strong> You must obtain proper opt-in consent from recipients before sending WhatsApp, email, or SMS messages. Unsolicited spam, abusive content, or prohibited commercial messaging is strictly forbidden.
              </li>
              <li>
                <strong>Payments &amp; Escrow:</strong> Payment processing, settlement timelines, and BYOK gateway configurations are subject to the terms of the applicable payment processor.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold text-slate-900">5. Subscriptions, Fees &amp; Quotas</h2>
            <p>
              Access to certain modules, usage quotas (including AI voice minutes, email limits, or seats), and transaction fees are governed by your selected subscription plan on{" "}
              <Link href="/pricing" className="text-nexa-brand font-semibold hover:underline">
                ofia.ng/pricing
              </Link>
              . Fees are disclosed before billing and are non-refundable except where required by law.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold text-slate-900">6. Intellectual Property</h2>
            <p>
              The Ofia platform, software, branding, trademarks, and documentation are owned by Ofia Technologies Ltd and protected by applicable intellectual property laws. You are granted a limited, non-exclusive, revocable license to use the Services in accordance with your subscription.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold text-slate-900">7. Termination</h2>
            <p>
              We may suspend or terminate access to accounts that violate these Terms, engage in fraudulent activity, or abuse third-party messaging/payment rails. Upon termination, you may request export or deletion of your data as described on our{" "}
              <Link href="/data-deletion" className="text-nexa-brand font-semibold hover:underline">
                User Data Deletion page
              </Link>
              .
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold text-slate-900">8. Limitation of Liability</h2>
            <p>
              The Services are provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;. To the fullest extent permitted by law, Ofia Technologies Ltd shall not be liable for indirect, incidental, special, or consequential damages, or losses resulting from third-party API outages (including Meta, telecom, or payment provider downtime).
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold text-slate-900">9. Governing Law</h2>
            <p>
              These Terms are governed by the laws of the Federal Republic of Nigeria, without regard to conflict-of-law principles.
            </p>
          </section>

          <section className="space-y-3 pt-4 border-t border-[var(--nexa-border)]">
            <h2 className="text-2xl font-bold text-slate-900">10. Contact</h2>
            <p>
              Questions regarding these Terms may be directed to{" "}
              <a href="mailto:hello@ofia.ng" className="text-nexa-brand font-semibold hover:underline">
                hello@ofia.ng
              </a>{" "}
              or{" "}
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
