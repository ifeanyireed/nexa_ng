"use client";

import React, { use, useEffect, useState } from "react";
import { ShoppingBag, ExternalLink, Briefcase, Send, CheckCircle2, Loader2 } from "lucide-react";

export default function PublicBioPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = use(params);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Lead form
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [leadSent, setLeadSent] = useState(false);

  useEffect(() => {
    fetch(`/api/bio/${encodeURIComponent(tenantSlug)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => {
        if (!json.success) throw new Error(json.error || "Bio page unavailable.");
        setData(json);
      })
      .catch((err) => setError(err?.message || "Bio page unavailable."))
      .finally(() => setLoading(false));
  }, [tenantSlug]);

  const handleTrackClick = (linkId: string) => {
    fetch(`/api/bio/${encodeURIComponent(tenantSlug)}/track`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "click", linkId }),
      keepalive: true,
    }).catch(() => {});
  };

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch(`/api/bio/${encodeURIComponent(tenantSlug)}/track`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "lead", name, email, phone, message }),
      });
      const json = await res.json();
      if (json.success) {
        setLeadSent(true);
        setName("");
        setEmail("");
        setPhone("");
        setMessage("");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center gap-2 text-sm">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6 text-center">
        <div className="space-y-2 max-w-sm">
          <h1 className="text-lg font-bold">Page Not Available</h1>
          <p className="text-xs text-slate-400">{error || "This Link-in-Bio page is currently unavailable."}</p>
        </div>
      </div>
    );
  }

  const primaryColor = data.page?.themeConfig?.primaryColor || "#E11D48";
  const backgroundColor = data.page?.themeConfig?.backgroundColor || "#0F172A";

  return (
    <div
      className="min-h-screen text-white py-10 px-4"
      style={{ backgroundColor }}
    >
      <div className="max-w-md mx-auto space-y-6">
        {/* HEADER */}
        <div className="text-center space-y-2">
          {data.tenantLogo ? (
            <img
              src={data.tenantLogo}
              alt={data.tenantName}
              className="w-20 h-20 rounded-full mx-auto object-contain bg-white p-1.5 shadow-lg"
            />
          ) : (
            <div
              className="w-20 h-20 rounded-full mx-auto flex items-center justify-center font-black text-2xl shadow-lg"
              style={{ backgroundColor: primaryColor }}
            >
              {String(data.tenantName || tenantSlug).slice(0, 2).toUpperCase()}
            </div>
          )}
          <h1 className="text-xl font-black">{data.page?.headline || data.tenantName}</h1>
          <p className="text-xs text-white/80">{data.page?.bioText}</p>
        </div>

        {/* BIO LINKS */}
        {Array.isArray(data.links) && data.links.length > 0 && (
          <div className="space-y-2.5">
            {data.links.map((lnk: any) => (
              <a
                key={lnk.id}
                href={lnk.targetUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => handleTrackClick(lnk.id)}
                className="w-full py-3 px-4 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 flex items-center justify-between text-sm font-bold transition-all"
              >
                <span className="truncate">{lnk.title}</span>
                <ExternalLink className="w-4 h-4 opacity-70 shrink-0" />
              </a>
            ))}
          </div>
        )}

        {/* AUTO-SYNCED SHOP PRODUCTS */}
        {Array.isArray(data.shopProducts) && data.shopProducts.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-white/80">
              <ShoppingBag className="w-4 h-4" />
              <span>Featured Storefront Products</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {data.shopProducts.map((prod: any) => (
                <a
                  key={prod.sku}
                  href={prod.checkoutUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 overflow-hidden flex flex-col justify-between transition-all"
                >
                  {prod.imageUrl && (
                    <div className="aspect-square bg-black/20 overflow-hidden">
                      <img
                        src={prod.imageUrl}
                        alt={prod.productName}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="p-2.5 space-y-1">
                    <div className="text-xs font-bold truncate">{prod.productName}</div>
                    <div className="text-[11px] font-mono text-emerald-300 font-bold">
                      ₦{Number(prod.unitPrice || 0).toLocaleString("en-NG")}
                    </div>
                  </div>
                </a>
              ))}
            </div>
          </div>
        )}

        {/* CAREERS LINK */}
        {data.page?.autoSyncCareers && (
          <a
            href="/careers"
            className="w-full py-3 px-4 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 flex items-center justify-between text-sm font-bold"
          >
            <span className="flex items-center gap-2">
              <Briefcase className="w-4 h-4" />
              We&apos;re Hiring — View Open Roles
            </span>
            <ExternalLink className="w-4 h-4 opacity-70" />
          </a>
        )}

        {/* INLINE CRM LEAD FORM */}
        {data.page?.crmLeadFormEnabled && (
          <div className="p-5 rounded-3xl bg-white/10 border border-white/15 space-y-3">
            <h2 className="text-sm font-extrabold">Send an Inquiry</h2>
            {leadSent ? (
              <div className="p-3 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                <span>Thank you! Our team has received your message.</span>
              </div>
            ) : (
              <form onSubmit={handleLeadSubmit} className="space-y-2.5">
                <input
                  type="text"
                  required
                  placeholder="Your Name *"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-black/25 border border-white/15 text-xs outline-none placeholder:text-white/50"
                />
                <input
                  type="email"
                  placeholder="Email Address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-black/25 border border-white/15 text-xs outline-none placeholder:text-white/50"
                />
                <input
                  type="tel"
                  placeholder="WhatsApp / Phone Number"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-black/25 border border-white/15 text-xs outline-none placeholder:text-white/50"
                />
                <textarea
                  rows={2}
                  placeholder="What are you interested in?"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-black/25 border border-white/15 text-xs outline-none placeholder:text-white/50"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{ backgroundColor: primaryColor }}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? "Sending..." : "Submit Inquiry"}</span>
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
