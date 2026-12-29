"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  Compass,
  ShoppingCart,
  Calendar,
  Tag,
  Mail,
  Wallet,
  Percent,
  Settings,
  User,
  LogOut,
  Phone,
  MessageSquare,
  MapPin,
  Clock,
  ShieldCheck,
  CheckCircle2,
  X,
  ArrowUpRight,
  Sparkles,
  Copy,
  Check,
  RotateCcw,
  CreditCard,
  Send,
  MessageCircle,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useStorefrontTenant } from "@/context/StorefrontTenantContext";
import { useBuyerAuth } from "@/context/BuyerAuthContext";
import { MOCK_STORES } from "@/data/mockStores";

interface ChatMessage {
  id: string;
  sender: "bot" | "user";
  text: string;
  time: string;
}

const VALID_VERTICALS = [
  "fashion",
  "cars",
  "food",
  "property",
  "gadgets",
  "beauty",
  "home-living",
  "pharmacy",
  "hardware",
  "retail",
  "dispatch",
] as const;

type ValidVertical = (typeof VALID_VERTICALS)[number];

export default function StickySidebarNav() {
  const pathname = usePathname();
  const { totalCount, setIsCartOpen, isCartOpen, activeVertical, setActiveVertical } = useCart();
  const { vertical: tenantVertical, store: dynamicStore, tenantSlug, isDispatchEnabled, isEscrowEnabled } = useStorefrontTenant();
  const { buyer, isAuthenticated, requireAuthModal } = useBuyerAuth();

  // Slide-over drawers state
  const [isInquiryOpen, setIsInquiryOpen] = useState(false);
  const [isWalletOpen, setIsWalletOpen] = useState(false);
  const [showPromoBadge, setShowPromoBadge] = useState(false);
  const [copiedPromo, setCopiedPromo] = useState(false);

  // Extract current vertical safely from pathname if present, or fallback to TenantContext or CartContext
  const segments = pathname.split("/").filter(Boolean);
  const detectedVertical = VALID_VERTICALS.find((v) => v === segments[0]);

  // Synchronize activeVertical with CartContext if on a vertical page
  useEffect(() => {
    if (detectedVertical) {
      setActiveVertical(detectedVertical);
    }
  }, [detectedVertical, setActiveVertical]);

  const currentVertical: ValidVertical =
    detectedVertical ||
    (VALID_VERTICALS.includes(tenantVertical as ValidVertical)
      ? (tenantVertical as ValidVertical)
      : null) ||
    (VALID_VERTICALS.includes(activeVertical as ValidVertical)
      ? (activeVertical as ValidVertical)
      : "fashion");
  const store = dynamicStore || MOCK_STORES[currentVertical] || MOCK_STORES.fashion;

  // Drawer handlers ensuring mutual exclusivity
  const openInquiryDrawer = () => {
    setIsCartOpen(false);
    setIsWalletOpen(false);
    setShowPromoBadge(false);
    setIsInquiryOpen((prev) => !prev);
  };

  const openWalletDrawer = () => {
    setIsCartOpen(false);
    setIsInquiryOpen(false);
    setShowPromoBadge(false);
    setIsWalletOpen((prev) => !prev);
  };

  const openCartDrawer = () => {
    setIsInquiryOpen(false);
    setIsWalletOpen(false);
    setShowPromoBadge(false);
    setIsCartOpen(true);
  };

  const togglePromoBadge = () => {
    setIsInquiryOpen(false);
    setIsWalletOpen(false);
    setIsCartOpen(false);
    setShowPromoBadge((prev) => !prev);
  };

  const closeAllDrawers = () => {
    setIsInquiryOpen(false);
    setIsWalletOpen(false);
    setIsCartOpen(false);
    setShowPromoBadge(false);
  };

  const handleLogout = () => {
    closeAllDrawers();
    try {
      localStorage.removeItem("ofia_user_session");
      localStorage.removeItem("ofia_auth_token");
    } catch {}
    if (pathname === "/account") {
      window.location.href = `/${currentVertical}`;
    }
  };

  // Live Concierge Chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: "msg-welcome-1",
      sender: "bot",
      text: `Hello! Welcome to ${store.name}. How can I assist you with products, sizing, or store orders today?`,
      time: "Just now",
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // Wallet / Refund states
  const [refundFormOpen, setRefundFormOpen] = useState(false);
  const [refundSubmitted, setRefundSubmitted] = useState(false);
  const [refundOrderRef, setRefundOrderRef] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundError, setRefundError] = useState<string | null>(null);
  const [refundSubmitting, setRefundSubmitting] = useState(false);
  const [walletBalance, setWalletBalance] = useState(0);
  const [walletTx, setWalletTx] = useState<any[]>([]);
  const [walletRefunds, setWalletRefunds] = useState<any[]>([]);
  const [walletOrders, setWalletOrders] = useState<any[]>([]);
  const [walletLoading, setWalletLoading] = useState(false);

  const loadWallet = useCallback(async () => {
    if (!tenantSlug || !buyer || (!buyer.email && !buyer.phone)) return;
    const params = new URLSearchParams({ tenant: tenantSlug });
    if (buyer.email) params.set("email", buyer.email);
    if (buyer.phone) params.set("phone", buyer.phone);
    setWalletLoading(true);
    try {
      const [w, o] = await Promise.all([
        fetch(`/api/storefront/wallet?${params.toString()}`, { cache: "no-store" }).then((r) => r.json()),
        fetch(`/api/storefront/orders?${params.toString()}`, { cache: "no-store" }).then((r) => r.json()),
      ]);
      if (w?.success) {
        setWalletBalance(Number(w.balance) || 0);
        setWalletTx(w.transactions || []);
        setWalletRefunds(w.refunds || []);
      }
      if (o?.success) {
        setWalletOrders(
          (o.orders || []).filter(
            (ord: any) =>
              String(ord.paymentStatus).toUpperCase() === "PAID" &&
              !(w?.refunds || []).some(
                (rf: any) => rf.orderNumber === ord.orderNumber && ["PENDING", "APPROVED"].includes(rf.status)
              )
          )
        );
      }
    } catch (err) {
      console.warn("[Wallet] load failed", err);
    } finally {
      setWalletLoading(false);
    }
  }, [tenantSlug, buyer?.id, buyer?.email, buyer?.phone]);

  useEffect(() => {
    if (isWalletOpen && isAuthenticated) loadWallet();
  }, [isWalletOpen, isAuthenticated, loadWallet]);

  // Auto-scroll chat
  useEffect(() => {
    if (isInquiryOpen) {
      chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatMessages, isTyping, isInquiryOpen]);

  // Vertical-specific Lookbook route
  const getLookbookHref = () => {
    if (currentVertical === "fashion") return "/fashion/lookbook";
    return `/${currentVertical}/catalog`;
  };

  // Vertical-specific Catalog route
  const getCatalogHref = () => {
    switch (currentVertical) {
      case "cars":
        return "/cars/listings";
      case "food":
        return "/food/menu";
      case "property":
        return "/property/listings";
      case "beauty":
        return "/beauty/products";
      default:
        return `/${currentVertical}/catalog`;
    }
  };

  // Vertical-specific Booking route & metadata
  const getBookingInfo = () => {
    switch (currentVertical) {
      case "fashion":
        return {
          href: "/fashion/custom-tailoring",
          label: "Book Fitting Atelier",
          shortLabel: "Fitting",
        };
      case "cars":
        return {
          href: "/cars/listings",
          label: "Book Showroom Test-Drive",
          shortLabel: "Test Drive",
        };
      case "food":
        return {
          href: "/food/custom-order",
          label: "Book Event Catering & Custom Cakes",
          shortLabel: "Catering",
        };
      case "property":
        return {
          href: "/property/listings",
          label: "Schedule In-Person / Video Tour",
          shortLabel: "Viewing",
        };
      case "gadgets":
        return {
          href: "/gadgets/repairs",
          label: "Book Hardware Diagnostic & Repair",
          shortLabel: "Diagnostics",
        };
      case "beauty":
        return {
          href: "/beauty/book-appointment",
          label: "Book Salon & Spa Specialist",
          shortLabel: "Salon Slot",
        };
      case "pharmacy":
        return {
          href: "/pharmacy/consultation",
          label: "Book Pharmacist Clinical Consultation",
          shortLabel: "Consult Rx",
        };
      case "hardware":
        return {
          href: "/hardware/calculator",
          label: "Book Solar Sizing & Site Survey",
          shortLabel: "Solar Survey",
        };
      case "home-living":
        return {
          href: "/home-living/delivery-options",
          label: "Book White-Glove Installation",
          shortLabel: "Installation",
        };
      case "retail":
        return {
          href: "/retail/customization",
          label: "Book Personal Shopper & Registry",
          shortLabel: "Registry",
        };
      default:
        return {
          href: "/account",
          label: "Customer Bookings & Services",
          shortLabel: "Bookings",
        };
    }
  };

  const bookingInfo = getBookingInfo();
  const catalogHref = getCatalogHref();
  const lookbookHref = getLookbookHref();

  // Determine the single active item for strictly exclusive highlighting
  const getActiveNav = ():
    | "home"
    | "lookbook"
    | "cart"
    | "booking"
    | "catalog"
    | "mail"
    | "wallet"
    | "promo"
    | "settings"
    | "account"
    | null => {
    // 1. Drawers & modals take top exclusive precedence
    if (isInquiryOpen) return "mail";
    if (isWalletOpen) return "wallet";
    if (isCartOpen) return "cart";
    if (showPromoBadge) return "promo";

    // 2. Bottom pinned routes
    if (pathname === "/account" || pathname.startsWith("/account/")) return "account";
    if (pathname === "/info" || pathname.startsWith("/info")) return "settings";

    // 3. Vertical service/booking routes
    if (
      pathname.includes("/custom-tailoring") ||
      pathname.includes("/book-test-drive") ||
      pathname.includes("/custom-order") ||
      pathname.includes("/schedule-viewing") ||
      pathname.includes("/repairs") ||
      pathname.includes("/book-appointment") ||
      pathname.includes("/consultation") ||
      pathname.includes("/calculator") ||
      pathname.includes("/delivery-options") ||
      pathname.includes("/customization")
    ) {
      return "booking";
    }

    // 4. Lookbook
    if (pathname.includes("/lookbook")) {
      return "lookbook";
    }

    // 5. Catalog, collections & products
    if (
      pathname.includes("/catalog") ||
      pathname.includes("/listings") ||
      pathname.includes("/menu") ||
      pathname.includes("/products") ||
      pathname.includes("/services") ||
      pathname.includes("/product/") ||
      pathname.includes("/listing/") ||
      pathname.includes("/item/") ||
      pathname.includes("/inspection") ||
      pathname.includes("/compare")
    ) {
      return "catalog";
    }

    // 6. True storefront home (exclusive to root or direct vertical slug)
    if (
      pathname === "/" ||
      VALID_VERTICALS.some((v) => pathname === `/${v}` || pathname === `/${v}/`)
    ) {
      return "home";
    }

    return null;
  };

  const activeNav = getActiveNav();

  const getDesktopNavClasses = (isActive: boolean) =>
    `w-11 h-11 rounded-full flex items-center justify-center transition-all ${
      isActive
        ? "bg-[#111318] text-white shadow-md scale-100"
        : "text-stone-500 hover:text-zinc-950 hover:bg-black/5"
    }`;

  const getDesktopBottomClasses = (isActive: boolean) =>
    `w-11 h-11 rounded-full flex items-center justify-center transition-all ${
      isActive
        ? "bg-[#111318] text-white shadow-md scale-100"
        : "text-stone-500 hover:text-zinc-950 hover:bg-black/5"
    }`;

  const getMobileNavClasses = (isActive: boolean) =>
    `p-2 rounded-2xl flex flex-col items-center transition-all ${
      isActive ? "bg-zinc-900 text-white shadow-xs" : "text-stone-500 hover:text-zinc-900"
    }`;

  const handleCopyCode = () => {
    navigator.clipboard.writeText("SUMMER50");
    setCopiedPromo(true);
    setTimeout(() => setCopiedPromo(false), 2000);
  };

  // Conversational response logic
  const handleSendMessage = (textToSend?: string) => {
    const text = (textToSend || chatInput).trim();
    if (!text) return;

    const userMessage: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender: "user",
      text,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setChatMessages((prev) => [...prev, userMessage]);
    setChatInput("");
    setIsTyping(true);

    setTimeout(() => {
      let replyText = `Thanks for messaging ${store.name}! Our showroom concierge has received this and will respond shortly. You can also chat with us directly on WhatsApp via the button above for instant photo sharing.`;

      const lower = text.toLowerCase();
      if (lower.includes("sizing") || lower.includes("size") || lower.includes("fit")) {
        replyText = `Our pieces follow bespoke contemporary tailoring. You can see exact garment measurements on each catalog item, or schedule a fitting with our master tailor via the Calendar icon.`;
      } else if (lower.includes("delivery") || lower.includes("dispatch") || lower.includes("shipping") || lower.includes("lagos")) {
        replyText = isDispatchEnabled
          ? `We dispatch directly from our Lekki showroom with live GPS courier tracking across Nigeria. Lagos deliveries arrive within 24-48 hours, with same-day express dispatch available!`
          : `We deliver from our store across Nigeria. Lagos deliveries typically arrive within 24-48 hours!`;
      } else if (lower.includes("return") || lower.includes("exchange") || lower.includes("refund")) {
        replyText = `All purchases are backed by Ofia Buyer Protection. If you need a size exchange or refund, you can request it anytime via the Store Wallet icon in the left menu!`;
      } else if (lower.includes("custom") || lower.includes("tailor") || lower.includes("book") || lower.includes("appointment")) {
        replyText = `We specialize in bespoke tailoring and tailored orders. Tap the Calendar icon on the sidebar to book your private session directly.`;
      } else if (lower.includes("price") || lower.includes("discount") || lower.includes("promo") || lower.includes("coupon")) {
        replyText = `You can apply code SUMMER50 at checkout for up to 50% off select seasonal capsule items. Tap the % icon on the sidebar to copy active coupons!`;
      } else if (lower.includes("hours") || lower.includes("location") || lower.includes("address")) {
        replyText = `Our showroom is located at ${store.contact.address}. We are open ${store.contact.operatingHours}.`;
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}-reply`,
          sender: "bot",
          text: replyText,
          time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      setIsTyping(false);
    }, 900);
  };

  const handleSubmitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantSlug || !buyer) return;
    setRefundError(null);
    setRefundSubmitting(true);
    try {
      const res = await fetch("/api/storefront/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REQUEST_REFUND",
          tenantSlug,
          email: buyer.email,
          phone: buyer.phone,
          orderNumber: refundOrderRef,
          reason: refundReason,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setRefundError(data?.error || "Could not submit your refund request.");
        return;
      }
      setRefundSubmitted(true);
      setRefundReason("");
      setRefundOrderRef("");
      loadWallet();
    } finally {
      setRefundSubmitting(false);
    }
  };

  const quickPrompts = [
    "What is your sizing guide?",
    isDispatchEnabled ? "How fast is dispatch in Lagos?" : "What are your delivery times?",
    "Can I book a custom fitting?",
    "What is your return policy?",
  ];

  return (
    <>
      {/* Desktop Sticky Icon Sidebar - Always Visible on Left */}
      <aside
        className="sticky top-0 h-screen max-h-screen h-dvh w-18 md:w-20 bg-white z-40 hidden lg:flex flex-col items-center justify-between pb-5 shrink-0 select-none"
        aria-label="Storefront Icon Navigation"
      >
        {/* Primary Navigation Stack */}
        <nav className="flex flex-col items-center gap-2 xl:gap-2.5 w-full px-3 pt-8 xl:pt-10">
          {/* 1. Storefront Home */}
          <div className="relative group flex items-center justify-center w-full">
            <Link
              href={`/${currentVertical}`}
              onClick={closeAllDrawers}
              className={getDesktopNavClasses(activeNav === "home")}
              title="Home"
            >
              <LayoutGrid className="w-5 h-5" />
            </Link>
            <span className="pointer-events-none absolute left-full ml-3 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-zinc-900 text-white text-xs font-medium rounded-xl whitespace-nowrap opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all duration-150 shadow-xl z-50 flex items-center">
              <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 bg-zinc-900 rotate-45 rounded-xs" />
              Home
            </span>
          </div>

          {/* 2. Compass / Editorial Lookbook */}
          <div className="relative group flex items-center justify-center w-full">
            <Link
              href={lookbookHref}
              onClick={closeAllDrawers}
              className={getDesktopNavClasses(activeNav === "lookbook")}
              title="Editorial Lookbook"
            >
              <Compass className="w-5 h-5" />
            </Link>
            <span className="pointer-events-none absolute left-full ml-3 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-zinc-900 text-white text-xs font-medium rounded-xl whitespace-nowrap opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all duration-150 shadow-xl z-50 flex items-center">
              <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 bg-zinc-900 rotate-45 rounded-xs" />
              Editorial Lookbook
            </span>
          </div>

          {/* 3. Shopping Cart / Bag with Live Counter Badge */}
          <div className="relative group flex items-center justify-center w-full">
            <button
              onClick={openCartDrawer}
              className={`relative ${getDesktopNavClasses(activeNav === "cart")} cursor-pointer`}
              title="Shopping Bag"
            >
              <ShoppingCart className="w-5 h-5" />
              {totalCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] font-black flex items-center justify-center shadow-xs">
                  {totalCount}
                </span>
              )}
            </button>
            <span className="pointer-events-none absolute left-full ml-3 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-zinc-900 text-white text-xs font-medium rounded-xl whitespace-nowrap opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all duration-150 shadow-xl z-50 flex items-center">
              <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 bg-zinc-900 rotate-45 rounded-xs" />
              {totalCount > 0 ? `Shopping Bag (${totalCount})` : "Shopping Bag"}
            </span>
          </div>

          {/* 4. Calendar / Bookings & Appointments */}
          <div className="relative group flex items-center justify-center w-full mb-3.5 xl:mb-4">
            <Link
              href={bookingInfo.href}
              onClick={closeAllDrawers}
              className={getDesktopNavClasses(activeNav === "booking")}
              title={bookingInfo.label}
            >
              <Calendar className="w-5 h-5" />
            </Link>
            <span className="pointer-events-none absolute left-full ml-3 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-zinc-900 text-white text-xs font-medium rounded-xl whitespace-nowrap opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all duration-150 shadow-xl z-50 flex items-center">
              <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 bg-zinc-900 rotate-45 rounded-xs" />
              {bookingInfo.label}
            </span>
          </div>

          {/* 5. Tag / Catalog & Special Drops */}
          <div className="relative group flex items-center justify-center w-full">
            <Link
              href={catalogHref}
              onClick={closeAllDrawers}
              className={getDesktopNavClasses(activeNav === "catalog")}
              title="Collections & Catalog"
            >
              <Tag className="w-5 h-5" />
            </Link>
            <span className="pointer-events-none absolute left-full ml-3 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-zinc-900 text-white text-xs font-medium rounded-xl whitespace-nowrap opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all duration-150 shadow-xl z-50 flex items-center">
              <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 bg-zinc-900 rotate-45 rounded-xs" />
              Collections & Catalog
            </span>
          </div>

          {/* 6. Mail / Live Concierge Chat Drawer (Light Mode) */}
          <div className="relative group flex items-center justify-center w-full">
            <button
              onClick={openInquiryDrawer}
              className={`${getDesktopNavClasses(activeNav === "mail")} cursor-pointer`}
              title="Live Concierge Chat"
            >
              <Mail className="w-5 h-5" />
            </button>
            <span className="pointer-events-none absolute left-full ml-3 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-zinc-900 text-white text-xs font-medium rounded-xl whitespace-nowrap opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all duration-150 shadow-xl z-50 flex items-center">
              <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 bg-zinc-900 rotate-45 rounded-xs" />
              Live Concierge Chat
            </span>
          </div>

          {/* 7. Wallet / Store Wallet & Customer Refunds */}
          <div className="relative group flex items-center justify-center w-full">
            <button
              onClick={openWalletDrawer}
              className={`${getDesktopNavClasses(activeNav === "wallet")} cursor-pointer`}
              title="Store Wallet & Refunds"
            >
              <Wallet className="w-5 h-5" />
            </button>
            <span className="pointer-events-none absolute left-full ml-3 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-zinc-900 text-white text-xs font-medium rounded-xl whitespace-nowrap opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all duration-150 shadow-xl z-50 flex items-center">
              <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 bg-zinc-900 rotate-45 rounded-xs" />
              Store Wallet & Refunds
            </span>
          </div>

          {/* 8. Percent / Promotional Campaign */}
          <div className="relative group flex items-center justify-center w-full">
            <button
              onClick={togglePromoBadge}
              className={`${getDesktopNavClasses(activeNav === "promo")} cursor-pointer`}
              title="Active Offers & Vouchers"
            >
              <Percent className="w-5 h-5" />
            </button>
            <span className="pointer-events-none absolute left-full ml-3 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-zinc-900 text-white text-xs font-medium rounded-xl whitespace-nowrap opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all duration-150 shadow-xl z-50 flex items-center">
              <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 bg-zinc-900 rotate-45 rounded-xs" />
              Active Offers & Vouchers
            </span>
          </div>
        </nav>

        {/* Bottom Pinned Controls (Settings, Account & Logout) */}
        <div className="flex flex-col items-center gap-2 xl:gap-2.5 w-full px-3 pt-3 pb-2">
          {/* Store Info & Policies */}
          <div className="relative group flex items-center justify-center w-full">
            <Link
              href={`/info?vertical=${currentVertical}`}
              onClick={closeAllDrawers}
              className={getDesktopBottomClasses(activeNav === "settings")}
              title="Store Info & Policies"
            >
              <Settings className="w-5 h-5" />
            </Link>
            <span className="pointer-events-none absolute left-full ml-3 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-zinc-900 text-white text-xs font-medium rounded-xl whitespace-nowrap opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all duration-150 shadow-xl z-50 flex items-center">
              <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 bg-zinc-900 rotate-45 rounded-xs" />
              Store Info & Policies
            </span>
          </div>

          {/* Customer Profile / Account */}
          <div className="relative group flex items-center justify-center w-full">
            <Link
              href="/account"
              onClick={closeAllDrawers}
              className={getDesktopBottomClasses(activeNav === "account")}
              title="Customer Account"
            >
              <User className="w-5 h-5" />
            </Link>
            <span className="pointer-events-none absolute left-full ml-3 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-zinc-900 text-white text-xs font-medium rounded-xl whitespace-nowrap opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all duration-150 shadow-xl z-50 flex items-center">
              <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 bg-zinc-900 rotate-45 rounded-xs" />
              Customer Account
            </span>
          </div>

          {/* Logout Button */}
          <div className="relative group flex items-center justify-center w-full">
            <button
              onClick={handleLogout}
              className={`${getDesktopBottomClasses(false)} cursor-pointer`}
              title="Log Out"
            >
              <LogOut className="w-5 h-5" />
            </button>
            <span className="pointer-events-none absolute left-full ml-3 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-zinc-900 text-white text-xs font-medium rounded-xl whitespace-nowrap opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all duration-150 shadow-xl z-50 flex items-center">
              <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 bg-zinc-900 rotate-45 rounded-xs" />
              Log Out
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Sticky Bottom Icon Bar (Always Visible on Small Screens) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md px-3 py-2 flex items-center justify-around shadow-lg"
        aria-label="Mobile Navigation Bar"
      >
        <Link
          href={`/${currentVertical}`}
          onClick={closeAllDrawers}
          className={getMobileNavClasses(activeNav === "home")}
          title="Home"
        >
          <LayoutGrid className="w-5 h-5" />
        </Link>

        <Link
          href={lookbookHref}
          onClick={closeAllDrawers}
          className={getMobileNavClasses(activeNav === "lookbook")}
          title="Lookbook"
        >
          <Compass className="w-5 h-5" />
        </Link>

        <Link
          href={bookingInfo.href}
          onClick={closeAllDrawers}
          className={getMobileNavClasses(activeNav === "booking")}
          title={bookingInfo.shortLabel}
        >
          <Calendar className="w-5 h-5" />
        </Link>

        <button
          onClick={openCartDrawer}
          className={`relative ${getMobileNavClasses(activeNav === "cart")} cursor-pointer`}
          title="Bag"
        >
          <ShoppingCart className="w-5 h-5" />
          {totalCount > 0 && (
            <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] font-black flex items-center justify-center">
              {totalCount}
            </span>
          )}
        </button>

        <button
          onClick={openInquiryDrawer}
          className={`${getMobileNavClasses(activeNav === "mail")} cursor-pointer`}
          title="Live Chat"
        >
          <Mail className="w-5 h-5" />
        </button>

        <button
          onClick={openWalletDrawer}
          className={`${getMobileNavClasses(activeNav === "wallet")} cursor-pointer`}
          title="Wallet & Refunds"
        >
          <Wallet className="w-5 h-5" />
        </button>

        <Link
          href="/account"
          onClick={closeAllDrawers}
          className={getMobileNavClasses(activeNav === "account")}
          title="Account"
        >
          <User className="w-5 h-5" />
        </Link>

        <button
          onClick={handleLogout}
          className={`${getMobileNavClasses(false)} cursor-pointer`}
          title="Log Out"
        >
          <LogOut className="w-5 h-5" />
        </button>
      </nav>

      {/* LIVE CONCIERGE CHAT DRAWER (LIGHT MODE, MATCHING CART DRAWER) */}
      {isInquiryOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Backdrop */}
          <div
            onClick={() => setIsInquiryOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
          />

          {/* Drawer Body - Light Mode (Matching CartDrawer.tsx) */}
          <aside className="relative w-full max-w-md bg-white h-full shadow-2xl z-10 flex flex-col justify-between overflow-hidden animate-in slide-in-from-right duration-300">
            {/* Header (Matching Cart Drawer Header) */}
            <div className="p-4 sm:p-5 border-b border-stone-200 flex items-center justify-between bg-stone-50/90 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={store.logo}
                  alt={store.name}
                  className="w-9 h-9 object-contain shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="font-dropa font-bold text-base text-zinc-900 truncate">
                    {store.name} Concierge
                  </h3>
                  <div className="flex items-center gap-1.5 text-xs text-emerald-600 font-medium">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Online · Typically replies in ~2m</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* Direct WhatsApp Switch */}
                <a
                  href={`https://wa.me/${store.contact.whatsapp?.replace(/[^0-9]/g, "") || "2348025550192"}?text=${encodeURIComponent(
                    `Hello ${store.name}, I'm browsing your storefront on Ofia and have an inquiry.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition-colors flex items-center gap-1 text-xs font-semibold cursor-pointer"
                  title="Switch to WhatsApp"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">WhatsApp</span>
                </a>

                {/* Direct Call Switch */}
                <a
                  href={`tel:${store.contact.phone}`}
                  className="p-1.5 rounded-full text-stone-500 hover:text-zinc-900 hover:bg-stone-200 transition-colors"
                  title={`Call ${store.contact.phone}`}
                >
                  <Phone className="w-4 h-4" />
                </a>

                {/* Close Button */}
                <button
                  onClick={() => setIsInquiryOpen(false)}
                  className="p-1.5 rounded-full text-stone-500 hover:text-zinc-900 hover:bg-stone-200 transition-colors cursor-pointer"
                  aria-label="Close Chat"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Chat Thread Messages (Scrollable) */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5 bg-[#FAF9F5] min-h-0">
              {/* Showroom & Operating Hours Badge */}
              <div className="p-3 rounded-2xl bg-white border border-stone-200/80 shadow-2xs space-y-1.5 text-xs text-stone-600">
                <div className="flex items-center gap-2 text-stone-800 font-semibold">
                  <MapPin className="w-3.5 h-3.5 text-blue-600" />
                  <span className="truncate">{store.contact.address}</span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-stone-500">
                  <Clock className="w-3.5 h-3.5 text-amber-500" />
                  <span>{store.contact.operatingHours}</span>
                </div>
              </div>

              {/* Quick Suggestion Chips */}
              <div className="space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400 px-1">
                  Suggested Questions
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => handleSendMessage(prompt)}
                      className="text-left text-xs px-3 py-1.5 rounded-full bg-white hover:bg-stone-100 text-stone-700 border border-stone-200/80 font-medium transition-all shadow-2xs hover:border-stone-300 cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Message Bubbles */}
              <div className="space-y-3 pt-2">
                {chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex gap-2.5 items-end ${
                      msg.sender === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    {msg.sender === "bot" && (
                      <img
                        src={store.logo}
                        alt="Bot"
                        className="w-6 h-6 object-contain shrink-0 mb-1"
                      />
                    )}
                    <div
                      className={`max-w-[82%] sm:max-w-[78%] p-3.5 text-xs sm:text-sm leading-relaxed ${
                        msg.sender === "user"
                          ? "bg-[#111318] text-white rounded-2xl rounded-tr-xs shadow-xs"
                          : "bg-white text-zinc-900 border border-stone-200/80 rounded-2xl rounded-tl-xs shadow-2xs"
                      }`}
                    >
                      <p>{msg.text}</p>
                      <span
                        className={`text-[10px] mt-1.5 block font-medium ${
                          msg.sender === "user" ? "text-stone-400 text-right" : "text-stone-400"
                        }`}
                      >
                        {msg.time}
                      </span>
                    </div>
                  </div>
                ))}

                {/* Typing Indicator */}
                {isTyping && (
                  <div className="flex items-center gap-2 text-stone-500 text-xs">
                    <img
                      src={store.logo}
                      alt="Bot"
                      className="w-6 h-6 object-contain shrink-0"
                    />
                    <div className="bg-white border border-stone-200 px-3.5 py-2 rounded-2xl rounded-tl-xs shadow-2xs flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-stone-400 animate-bounce" />
                      <span className="w-1.5 h-1.5 rounded-full bg-stone-400 animate-bounce [animation-delay:0.2s]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-stone-400 animate-bounce [animation-delay:0.4s]" />
                    </div>
                  </div>
                )}
                <div ref={chatBottomRef} />
              </div>
            </div>

            {/* Chat Input Bar (Sticky at Bottom) */}
            <div className="p-3.5 sm:p-4 border-t border-stone-200 bg-white shrink-0">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  placeholder="Ask a question or inquire about an order..."
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  className="flex-1 px-4 py-2.5 rounded-full bg-stone-100 border border-stone-200 text-xs sm:text-sm text-zinc-900 placeholder-stone-400 focus:outline-hidden focus:bg-white focus:border-zinc-900 transition-all"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim()}
                  className="w-10 h-10 rounded-full bg-zinc-900 hover:bg-zinc-800 text-white flex items-center justify-center transition-all disabled:opacity-30 disabled:cursor-not-allowed shrink-0 shadow-xs cursor-pointer"
                  title="Send Message"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
              <div className="text-[10px] text-stone-400 text-center mt-2 flex items-center justify-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>Verified Direct Line · Powered by Ofia Live Commerce</span>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* STORE WALLET & CUSTOMER REFUNDS DRAWER (LIGHT MODE, MATCHING CART DRAWER) */}
      {isWalletOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Backdrop */}
          <div
            onClick={() => setIsWalletOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
          />

          {/* Drawer Body - Light Mode (Matching CartDrawer.tsx) */}
          <aside className="relative w-full max-w-md bg-white h-full shadow-2xl z-10 flex flex-col justify-between overflow-hidden animate-in slide-in-from-right duration-300">
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-stone-200 flex items-center justify-between bg-stone-50/90 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-800 shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-dropa font-bold text-base text-zinc-900 leading-tight">
                    Store Wallet &amp; Refunds
                  </h3>
                  <p className="text-xs text-stone-500">{store.name} Customer Credit</p>
                </div>
              </div>
              <button
                onClick={() => setIsWalletOpen(false)}
                className="p-1.5 rounded-full text-stone-500 hover:text-zinc-900 hover:bg-stone-200 transition-colors cursor-pointer"
                aria-label="Close Wallet Drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 bg-[#FAF9F5] min-h-0">
              {/* Wallet Balance Card */}
              <div className="relative overflow-hidden rounded-3xl p-5 bg-white text-stone-900 border border-stone-200/90 shadow-md space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-600 tracking-wide">
                    Available Store Credit
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Instant at Checkout
                  </span>
                </div>

                <div>
                  <span className="font-dropa text-3xl sm:text-4xl font-extrabold text-stone-900 tracking-tight">
                    {walletLoading && !isAuthenticated ? "" : `₦${walletBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  </span>
                  <p className="text-[11px] text-stone-500 mt-1">
                    {isAuthenticated ? `Apply your credit at checkout on ${store.name}.` : "Sign in to see your store credit and refunds."}
                  </p>
                </div>

                <div className="pt-1 flex items-center gap-2">
                  <button
                    onClick={() => {
                      setIsWalletOpen(false);
                      setIsCartOpen(true);
                    }}
                    className="flex-1 py-2 rounded-xl bg-blue-600 text-white hover:bg-blue-700 font-bold text-xs transition-colors shadow-xs cursor-pointer text-center"
                  >
                    Use Credit at Checkout
                  </button>
                  <button
                    onClick={() => { setRefundSubmitted(false); setRefundError(null); setRefundFormOpen(!refundFormOpen); }}
                    className="flex-1 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs transition-colors border border-stone-200 cursor-pointer text-center"
                  >
                    Request Refund
                  </button>
                </div>
              </div>

              {/* Request Refund Form Accordion */}
              {refundFormOpen && (
                <div className="p-4 rounded-2xl bg-white border border-stone-200/80 shadow-2xs space-y-3 animate-in fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-zinc-900 uppercase tracking-wider">
                      Submit Return / Refund Request
                    </span>
                    <button
                      onClick={() => setRefundFormOpen(false)}
                      className="text-stone-400 hover:text-stone-700 text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  {refundSubmitted ? (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-center space-y-1">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 mx-auto" />
                      <p className="text-xs font-bold text-emerald-900">Refund Request Logged</p>
                      <p className="text-[11px] text-emerald-700 leading-relaxed">
                        Your request was sent to the merchant. Approved refunds are credited to your Store Wallet.
                      </p>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmitRefund} className="space-y-2.5">
                      <div>
                        <label className="text-[11px] text-stone-600 font-semibold block mb-1">
                          Select Order
                        </label>
                        <select
                          value={refundOrderRef}
                          onChange={(e) => setRefundOrderRef(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-stone-50 border border-stone-200 text-xs text-zinc-900 focus:outline-hidden"
                        >
                          <option value="">{walletOrders.length ? "Select an order" : "No eligible orders"}</option>
                          {walletOrders.map((ord: any) => (
                            <option key={ord.orderNumber} value={ord.orderNumber}>
                              Order #{ord.orderNumber} (₦{Number(ord.rawAmount).toLocaleString()})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-[11px] text-stone-600 font-semibold block mb-1">
                          Reason for Refund / Exchange
                        </label>
                        <input
                          type="text"
                          required
                          value={refundReason}
                          onChange={(e) => setRefundReason(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-stone-50 border border-stone-200 text-xs text-zinc-900 focus:outline-hidden"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={refundSubmitting || !refundOrderRef}
                        className="w-full py-2.5 rounded-full bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-xs transition-colors shadow-xs cursor-pointer"
                      >
                        {refundSubmitting ? "Submitting..." : "Submit Refund Request"}
                      </button>
                      {refundError && <p className="text-[11px] font-semibold text-rose-700">{refundError}</p>}
                    </form>
                  )}
                </div>
              )}

              {/* Refund & Transaction Activity */}
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Recent Wallet &amp; Refund Activity
                </p>

                <div className="space-y-2 text-xs">
                  {!isAuthenticated ? (
                    <button
                      onClick={() => requireAuthModal("Sign in to view your store wallet and refunds.")}
                      className="w-full p-3 rounded-2xl bg-white border border-stone-200/80 text-stone-700 font-bold cursor-pointer"
                    >
                      Sign in to view wallet activity
                    </button>
                  ) : walletTx.length === 0 && walletRefunds.length === 0 ? (
                    <div className="p-3 rounded-2xl bg-white border border-stone-200/80 text-stone-500 text-center">
                      No wallet activity yet.
                    </div>
                  ) : (
                    <>
                      {walletRefunds
                        .filter((rf: any) => rf.status !== "APPROVED")
                        .map((rf: any) => (
                          <div key={rf.id} className="p-3 rounded-2xl bg-white border border-stone-200/80 shadow-2xs flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
                                <RotateCcw className="w-4 h-4" />
                              </div>
                              <div>
                                <p className="font-bold text-zinc-900">Refund request · Order #{rf.orderNumber}</p>
                                <p className="text-[11px] text-stone-500">
                                  {rf.status === "PENDING" ? "Awaiting merchant review" : "Declined"}
                                  {rf.resolutionNote ? ` · ${rf.resolutionNote}` : ""}
                                </p>
                              </div>
                            </div>
                            <span className="font-bold text-stone-500">₦{Number(rf.amount).toLocaleString()}</span>
                          </div>
                        ))}
                      {walletTx.map((tx: any) => {
                        const isDebit = tx.type === "ORDER_DEBIT";
                        return (
                          <div key={tx.id} className="p-3 rounded-2xl bg-white border border-stone-200/80 shadow-2xs flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${isDebit ? "bg-blue-50 text-blue-600" : "bg-emerald-50 text-emerald-600"}`}>
                                {isDebit ? <CreditCard className="w-4 h-4" /> : <RotateCcw className="w-4 h-4" />}
                              </div>
                              <div>
                                <p className="font-bold text-zinc-900">{tx.description || tx.type}</p>
                                <p className="text-[11px] text-stone-500">
                                  {new Date(tx.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                                </p>
                              </div>
                            </div>
                            <span className={`font-bold ${isDebit ? "text-stone-700" : "text-emerald-600"}`}>
                              {isDebit ? "-" : "+"}₦{Number(tx.amount).toLocaleString()}
                            </span>
                          </div>
                        );
                      })}
                    </>
                  )}
                </div>
              </div>

              {/* Ofia Buyer Protection Banner */}
              <div className="p-4 rounded-2xl bg-white border border-stone-200/80 shadow-2xs flex items-start gap-3 text-xs text-stone-600">
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-zinc-900 text-xs">Refunds & Store Credit</h4>
                  <p className="text-[11px] leading-relaxed mt-0.5">
                    Refund requests are reviewed by the merchant and credited to your Store Wallet once approved.
                  </p>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-stone-200 bg-white text-[11px] text-stone-500 flex items-center justify-between shrink-0">
              <Link href="/account" className="text-zinc-900 font-semibold hover:underline">
                View Complete Account History
              </Link>
              <span>{isEscrowEnabled ? "Instant Escrow Return" : "Store Credit & Returns"}</span>
            </div>
          </aside>
        </div>
      )}

      {/* FLOATING PROMO TOAST / VOUCHER SHEET */}
      {showPromoBadge && (
        <div className="fixed top-16 left-24 z-50 bg-[#111318] text-white px-5 py-4 rounded-2xl shadow-2xl border border-stone-700 flex items-center gap-4 animate-in fade-in slide-in-from-left-4 duration-200">
          <Sparkles className="w-6 h-6 text-amber-400 shrink-0" />
          <div className="text-xs space-y-0.5">
            <span className="font-bold text-sm block">Voucher Code: SUMMER50</span>
            <span className="text-zinc-400 block">50% off seasonal capsules &amp; free sizing exchange.</span>
          </div>
          <button
            onClick={handleCopyCode}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors cursor-pointer ml-1"
          >
            {copiedPromo ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedPromo ? "Copied" : "Copy"}</span>
          </button>
          <button
            onClick={() => setShowPromoBadge(false)}
            className="text-stone-400 hover:text-white text-xs ml-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </>
  );
}
