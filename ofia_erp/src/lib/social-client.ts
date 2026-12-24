import { getClientTenantSlug } from "@/lib/accounting-client";

function sanitizeHeaderValue(val: unknown): string {
  return String(val ?? "")
    .replace(/[^\x20-\x7E]/g, "")
    .trim();
}

export function getSocialActorHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem("erp_current_user");
    if (raw) {
      const u = JSON.parse(raw);
      const id = sanitizeHeaderValue(u.id);
      const email = sanitizeHeaderValue(u.email);
      const name = sanitizeHeaderValue(u.name);
      const role = sanitizeHeaderValue(u.role);
      const department = sanitizeHeaderValue(u.department);
      return {
        ...(id ? { "x-actor-id": id } : {}),
        ...(email ? { "x-actor-email": email } : {}),
        ...(name ? { "x-actor-name": name } : {}),
        ...(role ? { "x-actor-role": role } : {}),
        ...(department ? { "x-actor-department": department } : {}),
      };
    }
  } catch {}
  return {};
}

export async function socialFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const tenant = sanitizeHeaderValue(getClientTenantSlug());
  const headers = new Headers(init.headers || {});
  if (tenant) {
    headers.set("x-tenant-slug", tenant);
  }
  const actorHeaders = getSocialActorHeaders();
  for (const [k, v] of Object.entries(actorHeaders)) {
    if (!headers.has(k) && v) headers.set(k, v);
  }
  if (!headers.has("Content-Type") && init.body && typeof init.body === "string") {
    headers.set("Content-Type", "application/json");
  }
  return fetch(path, {
    ...init,
    headers,
    cache: "no-store",
  });
}

export interface SocialBrandRecord {
  id: string;
  tenantSlug: string;
  name: string;
  slug: string;
  tagline: string;
  industry: string;
  logoUrl: string;
  primaryColor: string;
  secondaryColor: string;
  toneOfVoice: string;
  defaultHashtags: string;
  websiteUrl: string;
  isDefault: boolean;
  status: string;
  accountsCount: number;
  createdAt: string | null;
}

export interface SocialAccountRecord {
  id: string;
  tenantSlug: string;
  brandId?: string;
  platform: string;
  externalAccountId: string;
  accountHandle: string;
  displayName: string;
  avatarUrl: string;
  tokenExpiresAt: string | null;
  hasAccessToken: boolean;
  hasRefreshToken: boolean;
  scopes: string[];
  status: "connected" | "expiring" | "expired" | "revoked" | string;
  isExpiringSoon: boolean;
  isExpired: boolean;
  lastSyncedAt: string | null;
  lastError: string;
  metadata: Record<string, any>;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface SocialProviderStatus {
  provider: string;
  name: string;
  color: string;
  description: string;
  oauthSupported: boolean;
  requiredEnvVars: string[];
  supportsManualToken: boolean;
  configured: boolean;
  missingEnvVars: string[];
}

export interface SocialOverviewPayload {
  success: boolean;
  tenantSlug: string;
  planTier: string;
  vaultConfigured: boolean;
  socialSubModules: Record<string, boolean>;
  quotas: {
    maxBrands?: number;
    maxSocialAccounts: number;
    monthlyScheduledPosts: number;
    aiSocialCredits: number;
    automationRulesLimit: number;
  };
  metrics: {
    totalBrands?: number;
    totalAccounts: number;
    connectedAccounts: number;
    expiringAccounts: number;
    expiredAccounts: number;
    totalPosts: number;
    scheduledPosts: number;
    publishedPosts: number;
    pendingApprovals: number;
    openInbox: number;
    escalatedInbox: number;
    activeAutomationRules: number;
    activeCreators: number;
    activeAdvocacyKits: number;
  };
  providers: SocialProviderStatus[];
}

export interface SocialAssetRecord {
  id: string;
  tenantSlug: string;
  title: string;
  cloudinaryPublicId: string;
  mediaUrl: string;
  mediaType: string;
  aspectVariants: Record<string, string>;
  linkedShopSku: string;
  uploadedBy: string;
  createdAt: string | null;
}

export interface SocialBrandKit {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  fontHeading: string;
  watermarkText: string;
  defaultHashtags: string;
}

export interface SocialShopPhoto {
  sku: string;
  productName: string;
  imageUrl: string;
  currentStock: number;
  unitPrice: number;
}

export interface SocialPostApprovalRecord {
  id: string;
  postId: string;
  reviewerId: string;
  reviewerRole: string;
  decision: string;
  comment: string;
  createdAt: string | null;
}

export interface SocialPostRecord {
  id: string;
  tenantSlug: string;
  title: string;
  caption: string;
  mediaAssetIds: string[];
  targetAccountIds: string[];
  platformOverrides: Record<string, any>;
  postType: string;
  status: string;
  scheduledAt: string | null;
  publishedAt: string | null;
  externalPostIds: Record<string, string>;
  linkedShopSkus: string[];
  utmCampaign: string;
  utmParams: Record<string, any>;
  strategyCampaignId: string;
  strategyDeliverableId: string;
  aiGenerated: boolean;
  authorId: string;
  retryCount: number;
  lastError: string;
  createdAt: string | null;
  updatedAt: string | null;
  approvals?: SocialPostApprovalRecord[];
}

export interface SocialCatalogProduct {
  sku: string;
  productName: string;
  category: string;
  unitPrice: number;
  currentStock: number;
  status: string;
  imageUrl: string;
  checkoutUrl: string;
}

export interface SocialAutomationRule {
  id: string;
  tenantSlug: string;
  name: string;
  accountId: string;
  triggerSurface: "comment" | "dm" | "both" | string;
  keywords: string[];
  matchMode: "exact" | "contains" | string;
  publicReplyTemplate: string;
  dmReplyTemplate: string;
  linkedShopSku: string;
  storefrontCheckoutUrl: string;
  assignToCloserId: string;
  cooldownMinutes: number;
  isActive: boolean;
  triggerCount: number;
  createdAt: string | null;
}

export interface SocialBioPageConfig {
  id?: string;
  slug: string;
  headline: string;
  bioText: string;
  themeConfig: {
    primaryColor: string;
    backgroundColor: string;
  };
  autoSyncShop: boolean;
  autoSyncDeals: boolean;
  autoSyncCareers: boolean;
  crmLeadFormEnabled: boolean;
  isPublished: boolean;
}

export interface SocialBioLinkRecord {
  id: string;
  blockType: string;
  title: string;
  targetUrl: string;
  referenceId?: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  sortOrder?: number;
  clickCount: number;
  isActive: boolean;
}

export interface SocialInboxMessage {
  id: string;
  tenantSlug: string;
  accountId: string;
  platform: string;
  messageType: string;
  externalThreadId: string;
  externalMessageId: string;
  senderHandle: string;
  senderName: string;
  body: string;
  direction: string;
  sentiment: string;
  assignedToUserId: string;
  status: string;
  crmLeadId: string;
  shopOrderId: string;
  slaDueAt: string | null;
  repliedAt: string | null;
  createdAt: string | null;
}

export interface SocialAssigneeOption {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface SocialInboxOrderContext {
  id: string;
  orderNumber: string;
  customerName: string;
  totalAmount: string;
  status: string;
  paymentStatus: string;
  createdAt: string | null;
}

export interface SocialStrategyCampaign {
  id: string;
  name: string;
  status: string;
  revenueTarget: number;
  leadTarget: number;
  approvedBudget: number;
  startDate: string | null;
  endDate: string | null;
  socialPostsTotal: number;
  socialPostsPublished: number;
  socialPostsScheduled: number;
}

export interface SocialStrategyDeliverable {
  id: string;
  departmentCode: string;
  title: string;
  plannedTargetValue: number;
  plannedTargetUnit: string;
  submittedResultValue: number | null;
  status: string;
  dueDate: string | null;
  socialPostsTotal: number;
  socialPostsPublished: number;
  socialPostsScheduled: number;
}

export interface SocialAdSpendRecord {
  id: string;
  tenantSlug: string;
  campaignName: string;
  accountId: string;
  postId: string;
  strategyCampaignId: string;
  utmCampaign: string;
  currency: string;
  budgetAmount: number;
  actualSpend: number;
  periodStart: string | null;
  periodEnd: string | null;
  accountingBillId: string;
  verifiedOrdersCount: number;
  verifiedRevenueAmount: number;
  roas: number;
  createdAt: string | null;
}

export interface SocialRoiSummary {
  totalBudget: number;
  totalSpend: number;
  totalVerifiedOrders: number;
  totalVerifiedRevenue: number;
  blendedRoas: number;
  costPerVerifiedOrder: number;
  socialLeadsCount: number;
}

export interface SocialListeningMonitor {
  id: string;
  tenantSlug: string;
  name: string;
  monitorType: "keyword" | "hashtag" | "competitor" | string;
  queryTerms: string[];
  platforms: string[];
  autoEscalateNegative: boolean;
  escalationTargetRole: string;
  isActive: boolean;
  createdAt: string | null;
}

export interface SocialMentionRecord {
  id: string;
  tenantSlug: string;
  monitorId: string;
  platform: string;
  externalId: string;
  authorHandle: string;
  content: string;
  permalink: string;
  sentiment: "positive" | "neutral" | "negative" | string;
  sentimentScore: number;
  escalatedToRole: string;
  escalationTicketId: string;
  status: "new" | "reviewed" | "escalated" | "resolved" | string;
  createdAt: string | null;
}

export interface SocialCreatorRecord {
  id: string;
  tenantSlug: string;
  fullName: string;
  handle: string;
  platform: string;
  email: string;
  phone: string;
  referralCode: string;
  commissionRatePct: number;
  payoutBankDetails: Record<string, any>;
  status: string;
  createdAt: string | null;
}

export interface SocialCreatorCampaignRecord {
  id: string;
  tenantSlug: string;
  creatorId: string;
  creatorName: string;
  creatorHandle: string;
  referralCode: string;
  commissionRatePct: number;
  campaignName: string;
  brief: string;
  deliverableUrls: string[];
  usageRightsGranted: boolean;
  attributedOrdersCount: number;
  attributedRevenue: number;
  commissionEarned: number;
  payoutStatus: "pending" | "approved" | "pushed_to_ap" | "paid" | string;
  accountingApId: string;
  createdAt: string | null;
}

export interface SocialAdvocacyKit {
  id: string;
  tenantSlug: string;
  title: string;
  captionTemplate: string;
  mediaUrl: string;
  targetUrl: string;
  utmCampaign: string;
  eligibleAudience: string;
  hrQuestId: string;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string | null;
}

export interface SocialAdvocacyShare {
  id: string;
  tenantSlug: string;
  kitId: string;
  userId: string;
  userRole: string;
  trackingCode: string;
  channel: string;
  clicksCount: number;
  conversionsCount: number;
  createdAt: string | null;
}

export interface SocialAdvocacyLeaderboardEntry {
  userId: string;
  userName: string;
  userRole: string;
  sharesCount: number;
  totalClicks: number;
  totalConversions: number;
}

export interface SocialAnalyticsFunnel {
  tenantSlug: string;
  generatedAt: string;
  summary: {
    impressions: number;
    reach: number;
    engagements: number;
    engagementRatePct: number;
    bioClicks: number;
    advocacyClicks: number;
    totalLinkClicks: number;
    socialLeads: number;
    verifiedOrders: number;
    verifiedRevenue: number;
    totalAdSpend: number;
    creatorCommissions: number;
    roas: number;
  };
  byPlatform: Array<{
    platform: string;
    posts: number;
    engagements: number;
    inboxMessages: number;
  }>;
  topPosts: Array<{
    id: string;
    title: string;
    caption: string;
    status: string;
    publishedAt: string | null;
    utmCampaign: string;
  }>;
  dailySeries: Array<{
    date: string;
    impressions: number;
    engagements: number;
    linkClicks: number;
    leads: number;
    orders: number;
    revenue: number;
  }>;
}
