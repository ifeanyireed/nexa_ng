"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Check,
  PackageCheck,
  Truck,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { useStorefrontTenant } from "@/context/StorefrontTenantContext";

function ConfirmationContent() {
  const searchParams = useSearchParams();
  const orderRef = searchParams.get("ref") || "";
  const customerName = searchParams.get("name") || "Customer";
  const { tenantSlug: contextTenantSlug, isDispatchEnabled, isEscrowEnabled } = useStorefrontTenant();
  const tenantSlug = searchParams.get("tenant") || contextTenantSlug;
  const isEscrow = isEscrowEnabled && searchParams.get("escrow") === "1";
  const returnHref = tenantSlug ? "/" : "/templates";
  const returnLabel = tenantSlug ? `Back to Storefront` : "Explore All Templates";

  return (
    <div className="max-w-2xl mx-auto p-8 sm:p-12 rounded-3xl bg-white border border-stone-200 shadow-xl text-center space-y-6 animate-fade-in">
      <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
        <Check className="w-8 h-8" />
      </div>

      <div className="space-y-2">
        <span className="px-3.5 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-bold uppercase tracking-wider">
          Order Reference: {orderRef}
        </span>
        <h1 className="font-dropa text-3xl font-bold text-stone-900">
          Payment Confirmed, {customerName}!
        </h1>
        <p className="text-stone-600 text-sm max-w-md mx-auto leading-relaxed">
          {isDispatchEnabled
            ? "Your order has been transmitted directly to the merchant atelier. A live GPS dispatch tracking link has been sent to your WhatsApp number."
            : "Your order has been received by the merchant and a confirmation has been sent to your contact details."}
        </p>
      </div>

      <div className="p-5 rounded-2xl bg-stone-50 border border-stone-200 text-xs text-left space-y-3">
        <div className="flex items-center gap-2 text-stone-800 font-bold">
          <Truck className="w-4 h-4 text-blue-600" />
          <span>{isDispatchEnabled ? "Estimated Dispatch Timeline" : "Order Fulfillment Timeline"}</span>
        </div>
        <p className="text-stone-600 leading-relaxed">
          {isDispatchEnabled
            ? "Standard orders are processed within 2-4 hours. You will receive an SMS and email notification once your rider picks up the parcel."
            : "Standard orders are processed within 2-4 hours. The merchant will reach out regarding your order fulfillment."}
        </p>
        <div className="pt-2 border-t border-stone-200 flex items-center justify-between text-stone-500">
          <span>
            {isEscrow
              ? "Escrow Protection: Active (Vault Secured)"
              : isEscrowEnabled
              ? "Direct Settlement: Split Cleared (100% Paid)"
              : "Payment Status: Confirmed (100% Paid)"}
          </span>
          <span className="text-emerald-700 font-bold">
            {isEscrow ? "Held until Delivery OTP" : "Order Paid"}
          </span>
        </div>
      </div>

      <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
        <Link
          href={`/order-tracking?ref=${encodeURIComponent(orderRef)}${tenantSlug ? `&tenant=${encodeURIComponent(tenantSlug)}` : ""}`}
          className="px-6 py-3 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-blue-600/30 transition-colors"
        >
          <Truck className="w-4 h-4" />
          <span>{isDispatchEnabled ? "Track Live Dispatch" : "View Order Status"}</span>
        </Link>
        <Link
          href={returnHref}
          className="px-6 py-3 rounded-full border border-stone-300 hover:bg-stone-50 text-stone-700 font-bold text-xs flex items-center gap-2 transition-colors"
        >
          <span>{returnLabel}</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}

export default function OrderConfirmedPage() {
  return (
    <div className="min-h-screen bg-white text-[#111318] flex items-center justify-center py-16 px-4 sm:px-6 lg:px-8">
      <Suspense fallback={<div className="text-center text-xs text-stone-500">Loading order details...</div>}>
        <ConfirmationContent />
      </Suspense>
    </div>
  );
}
