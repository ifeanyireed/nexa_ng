import crypto from "crypto";
import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import { ensureSocialTables } from "@/lib/social-db";
import { buildTenantKey, getRedisClient } from "@/lib/redis";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ tenantSlug: string }> }
) {
  const { tenantSlug: rawSlug } = await params;
  const tenantSlug = (rawSlug || "").toLowerCase().trim();
  if (!tenantSlug) {
    return NextResponse.json({ success: false, error: "tenantSlug is required" }, { status: 400 });
  }

  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  // Lightweight Redis rate limit
  const redis = getRedisClient();
  if (redis) {
    try {
      const ip = request.headers.get("x-forwarded-for") || "unknown";
      const ipHash = crypto.createHash("sha256").update(ip).digest("hex").slice(0, 12);
      const rlKey = buildTenantKey("social", tenantSlug, "bio_rl", ipHash);
      const count = await redis.incr(rlKey);
      if (count === 1) await redis.expire(rlKey, 60);
      if (count > 60) {
        return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
      }
    } catch {}
  }

  const sql = await getTenantSql(tenantSlug);
  await ensureSocialTables(sql, tenantSlug);

  if (body.action === "click" && body.linkId) {
    await sql`
      UPDATE social_bio_links
      SET click_count = click_count + 1, updated_at = NOW()
      WHERE id = ${String(body.linkId)}
        AND LOWER(tenant_slug) = ${tenantSlug};
    `;
    return NextResponse.json({ success: true });
  }

  if (body.action === "lead") {
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim();
    const phone = String(body.phone || "").trim();
    const message = String(body.message || "").trim();

    if (!name || (!email && !phone)) {
      return NextResponse.json(
        { success: false, error: "Name and email or phone are required." },
        { status: 400 }
      );
    }

    await sql`
      INSERT INTO social_inbox_messages (
        id, tenant_slug, account_id, platform, message_type, external_message_id,
        sender_handle, sender_name, body, direction, status
      ) VALUES (
        ${`soc_bio_${randomUUID()}`}, ${tenantSlug}, '', 'bio', 'dm',
        ${`bio_lead_${randomUUID()}`}, ${email || phone}, ${name},
        ${message || `Lead inquiry from Link-in-Bio (${email || phone})`},
        'inbound', 'open'
      );
    `;

    // Best-effort insert into crm_leads if present in tenant DB
    try {
      await sql`
        INSERT INTO crm_leads (
          id, tenant_slug, name, email, phone, source, notes, status, created_at
        ) VALUES (
          ${`lead_${randomUUID()}`}, ${tenantSlug}, ${name}, ${email}, ${phone},
          'social_bio', ${message}, 'NEW', NOW()
        );
      `;
    } catch {}

    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ success: false, error: "Unsupported track action" }, { status: 400 });
}
