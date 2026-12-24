import { randomUUID } from "crypto";
import { buildTenantKey, getRedisClient } from "@/lib/redis";
import { getSocialAdapter } from "@/lib/social-adapters";
import { decryptSocialToken } from "@/lib/social-vault";

const APPROVER_ROLES = new Set(["admin", "md", "general_manager", "manager"]);

export function canApproveSocialPosts(role: string): boolean {
  return APPROVER_ROLES.has((role || "").toLowerCase().trim());
}

export interface PublishSocialPostResult {
  published: boolean;
  skipped?: boolean;
  reason?: string;
  pausedOutOfStock?: boolean;
  externalPostIds?: Record<string, string>;
  errors?: Record<string, string>;
}

/**
 * Publishes a single social post across its target accounts with:
 * 1. Atomic Upstash Redis lock (prevents duplicate concurrent publishes)
 * 2. Shop inventory stock-zero auto-pause guard
 * 3. Decrypted OAuth token execution & exponential retry backoff
 */
export async function publishSocialPost(
  sql: any,
  tenantSlug: string,
  postId: string
): Promise<PublishSocialPostResult> {
  const cleanSlug = tenantSlug.toLowerCase().trim();
  const lockKey = buildTenantKey("social", cleanSlug, "publish", postId);
  const redis = getRedisClient();
  const lockToken = randomUUID();

  if (redis) {
    try {
      const acquired = await redis.set(lockKey, lockToken, { nx: true, ex: 300 });
      if (!acquired) {
        return { published: false, skipped: true, reason: "already_locked" };
      }
    } catch {
      // Fail-open if Redis transient error
    }
  }

  try {
    const postRows = await sql`
      SELECT *
      FROM social_posts
      WHERE id = ${postId}
        AND LOWER(tenant_slug) = ${cleanSlug}
      LIMIT 1;
    `;

    if (!postRows || postRows.length === 0) {
      return { published: false, skipped: true, reason: "post_not_found" };
    }

    const post = postRows[0];
    if (post.status === "published") {
      return { published: false, skipped: true, reason: "already_published" };
    }

    // 1. Stock-zero auto-pause guard for Shop-linked promos
    const linkedSkus: string[] = Array.isArray(post.linked_shop_skus)
      ? post.linked_shop_skus.map((s: any) => String(s || "").trim()).filter(Boolean)
      : [];

    if (linkedSkus.length > 0) {
      try {
        const invRows = await sql`
          SELECT sku, current_stock
          FROM shop_inventory
          WHERE LOWER(tenant_slug) = ${cleanSlug}
            AND sku = ANY(${linkedSkus});
        `;
        const outOfStock = (invRows || []).filter(
          (r: any) => Number(r.current_stock ?? 0) <= 0
        );
        if (outOfStock.length > 0) {
          const skuList = outOfStock.map((r: any) => r.sku).join(", ");
          await sql`
            UPDATE social_posts
            SET
              status = 'paused_out_of_stock',
              last_error = ${`Paused automatically: promoted SKU(s) out of stock (${skuList})`},
              updated_at = NOW()
            WHERE id = ${postId}
              AND LOWER(tenant_slug) = ${cleanSlug};
          `;
          return {
            published: false,
            pausedOutOfStock: true,
            reason: `Out of stock: ${skuList}`,
          };
        }
      } catch {
        // shop_inventory may not be provisioned yet on non-retail tenants
      }
    }

    // 2. Mark publishing
    await sql`
      UPDATE social_posts
      SET status = 'publishing', updated_at = NOW()
      WHERE id = ${postId}
        AND LOWER(tenant_slug) = ${cleanSlug};
    `;

    // 3. Resolve media asset URLs
    const mediaIds: string[] = Array.isArray(post.media_asset_ids)
      ? post.media_asset_ids.map((id: any) => String(id || "").trim()).filter(Boolean)
      : [];

    let mediaUrls: string[] = [];
    if (mediaIds.length > 0) {
      const assetRows = await sql`
        SELECT id, media_url
        FROM social_assets
        WHERE LOWER(tenant_slug) = ${cleanSlug}
          AND id = ANY(${mediaIds});
      `;
      mediaUrls = (assetRows || []).map((a: any) => String(a.media_url)).filter(Boolean);
    }

    // 4. Resolve target accounts
    const targetAccountIds: string[] = Array.isArray(post.target_account_ids)
      ? post.target_account_ids.map((id: any) => String(id || "").trim()).filter(Boolean)
      : [];

    if (targetAccountIds.length === 0) {
      await sql`
        UPDATE social_posts
        SET
          status = 'failed',
          retry_count = retry_count + 1,
          last_error = 'No target social accounts selected for publishing.',
          updated_at = NOW()
        WHERE id = ${postId}
          AND LOWER(tenant_slug) = ${cleanSlug};
      `;
      return { published: false, errors: { "*": "No target accounts selected." } };
    }

    const accountRows = await sql`
      SELECT id, platform, external_account_id, access_token_enc, metadata
      FROM social_accounts
      WHERE LOWER(tenant_slug) = ${cleanSlug}
        AND id = ANY(${targetAccountIds});
    `;

    const externalPostIds: Record<string, string> = {};
    const errors: Record<string, string> = {};

    for (const acc of accountRows || []) {
      const adapter = getSocialAdapter(acc.platform);
      if (!adapter?.publishPost) {
        errors[acc.id] = `Direct publishing is not supported for '${acc.platform}'.`;
        continue;
      }
      if (!acc.access_token_enc) {
        errors[acc.id] = `Account '${acc.id}' has no encrypted access token.`;
        continue;
      }

      try {
        const accessToken = decryptSocialToken(acc.access_token_enc);
        const result = await adapter.publishPost(
          accessToken,
          {
            caption: String(post.caption || ""),
            mediaUrls,
            postType: post.post_type || "feed",
          },
          {
            externalAccountId: String(acc.external_account_id || ""),
            metadata: acc.metadata && typeof acc.metadata === "object" ? acc.metadata : {},
          }
        );
        if (result.externalPostId) {
          externalPostIds[acc.id] = result.externalPostId;
        }
      } catch (pubErr: any) {
        errors[acc.id] = String(pubErr?.message || "Publish failed");
      }
    }

    const successCount = Object.keys(externalPostIds).length;
    const errorCount = Object.keys(errors).length;

    if (successCount > 0) {
      const partialErr =
        errorCount > 0 ? `Partial errors: ${JSON.stringify(errors)}` : "";
      await sql`
        UPDATE social_posts
        SET
          status = 'published',
          published_at = NOW(),
          external_post_ids = ${JSON.stringify(externalPostIds)}::jsonb,
          last_error = ${partialErr},
          updated_at = NOW()
        WHERE id = ${postId}
          AND LOWER(tenant_slug) = ${cleanSlug};
      `;
      return { published: true, externalPostIds, errors: errorCount > 0 ? errors : undefined };
    }

    // All target channels failed -> backoff retry or mark failed
    const nextRetry = Number(post.retry_count || 0) + 1;
    const isFinalFailure = nextRetry >= 3;
    const backoffMinutes = nextRetry === 1 ? 5 : 15;
    const nextScheduledAt = new Date(Date.now() + backoffMinutes * 60 * 1000).toISOString();

    await sql`
      UPDATE social_posts
      SET
        status = ${isFinalFailure ? "failed" : "scheduled"},
        retry_count = ${nextRetry},
        scheduled_at = ${isFinalFailure ? post.scheduled_at : nextScheduledAt},
        last_error = ${JSON.stringify(errors)},
        updated_at = NOW()
      WHERE id = ${postId}
        AND LOWER(tenant_slug) = ${cleanSlug};
    `;

    return { published: false, errors };
  } finally {
    if (redis) {
      try {
        await redis.del(lockKey);
      } catch {}
    }
  }
}
