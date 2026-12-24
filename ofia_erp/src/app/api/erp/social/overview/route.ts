import { NextResponse } from "next/server";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";
import { getTenantSubscriptionState } from "@/lib/subscription-enforcer";
import { isSocialVaultConfigured } from "@/lib/social-vault";
import { listProviderStatuses } from "@/lib/social-adapters";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const tenantRes = await resolveSocialTenant(request);
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor)) {
    return NextResponse.json(
      { success: false, error: "Forbidden: insufficient role permissions for Social Media Manager." },
      { status: 403 }
    );
  }

  try {
    const subState = await getTenantSubscriptionState(tenantSlug);
    const socialQuotas = subState.plan.quotas.socialQuotas || {
      maxBrands: 2,
      maxSocialAccounts: 5,
      monthlyScheduledPosts: 250,
      aiSocialCredits: 300,
      automationRulesLimit: 10,
    };

    const [brandStats] = await sql`
      SELECT COUNT(*)::int AS total_brands
      FROM social_brands
      WHERE LOWER(tenant_slug) = ${tenantSlug};
    `;

    const [accountStats] = await sql`
      SELECT
        COUNT(*)::int AS total_accounts,
        COUNT(*) FILTER (WHERE status = 'connected')::int AS connected_accounts,
        COUNT(*) FILTER (WHERE status = 'expiring' OR (token_expires_at IS NOT NULL AND token_expires_at <= NOW() + INTERVAL '7 days' AND token_expires_at > NOW()))::int AS expiring_accounts,
        COUNT(*) FILTER (WHERE status = 'expired' OR (token_expires_at IS NOT NULL AND token_expires_at <= NOW()))::int AS expired_accounts
      FROM social_accounts
      WHERE LOWER(tenant_slug) = ${tenantSlug};
    `;

    const [postStats] = await sql`
      SELECT
        COUNT(*)::int AS total_posts,
        COUNT(*) FILTER (WHERE status = 'scheduled')::int AS scheduled_posts,
        COUNT(*) FILTER (WHERE status = 'published')::int AS published_posts,
        COUNT(*) FILTER (WHERE status = 'pending_approval')::int AS pending_approvals
      FROM social_posts
      WHERE LOWER(tenant_slug) = ${tenantSlug};
    `;

    const [inboxStats] = await sql`
      SELECT
        COUNT(*) FILTER (WHERE status IN ('open', 'in_progress'))::int AS open_inbox,
        COUNT(*) FILTER (WHERE status = 'escalated')::int AS escalated_inbox
      FROM social_inbox_messages
      WHERE LOWER(tenant_slug) = ${tenantSlug};
    `;

    const [autoStats] = await sql`
      SELECT COUNT(*) FILTER (WHERE is_active = TRUE)::int AS active_rules
      FROM social_automation_rules
      WHERE LOWER(tenant_slug) = ${tenantSlug};
    `;

    const [creatorStats] = await sql`
      SELECT COUNT(*) FILTER (WHERE status = 'active')::int AS active_creators
      FROM social_creators
      WHERE LOWER(tenant_slug) = ${tenantSlug};
    `;

    const [advocacyStats] = await sql`
      SELECT COUNT(*) FILTER (WHERE is_active = TRUE)::int AS active_kits
      FROM social_advocacy_kits
      WHERE LOWER(tenant_slug) = ${tenantSlug};
    `;

    return NextResponse.json({
      success: true,
      tenantSlug,
      planTier: subState.planTier,
      vaultConfigured: isSocialVaultConfigured(),
      socialSubModules: subState.socialSubModules,
      quotas: socialQuotas,
      metrics: {
        totalBrands: Number(brandStats?.total_brands || 0),
        totalAccounts: Number(accountStats?.total_accounts || 0),
        connectedAccounts: Number(accountStats?.connected_accounts || 0),
        expiringAccounts: Number(accountStats?.expiring_accounts || 0),
        expiredAccounts: Number(accountStats?.expired_accounts || 0),
        totalPosts: Number(postStats?.total_posts || 0),
        scheduledPosts: Number(postStats?.scheduled_posts || 0),
        publishedPosts: Number(postStats?.published_posts || 0),
        pendingApprovals: Number(postStats?.pending_approvals || 0),
        openInbox: Number(inboxStats?.open_inbox || 0),
        escalatedInbox: Number(inboxStats?.escalated_inbox || 0),
        activeAutomationRules: Number(autoStats?.active_rules || 0),
        activeCreators: Number(creatorStats?.active_creators || 0),
        activeAdvocacyKits: Number(advocacyStats?.active_kits || 0),
      },
      providers: listProviderStatuses(),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load social overview" },
      { status: 500 }
    );
  }
}
