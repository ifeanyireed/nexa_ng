import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const tenantRes = await resolveSocialTenant(request, body, "social_listening");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_listening")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const rawRole = String(body.targetRole || "dispatcher").toLowerCase().trim();
  const targetRole = ["dispatcher", "shop", "manager"].includes(rawRole)
    ? rawRole
    : "dispatcher";

  const rows = await sql`
    SELECT *
    FROM social_mentions
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    LIMIT 1;
  `;

  if (!rows || rows.length === 0) {
    return NextResponse.json({ success: false, error: "Mention not found" }, { status: 404 });
  }
  const mention = rows[0];
  const ticketId = mention.escalation_ticket_id || `esc_${randomUUID().slice(0, 8)}`;

  const [updated] = await sql`
    UPDATE social_mentions
    SET
      status = 'escalated',
      escalated_to_role = ${targetRole},
      escalation_ticket_id = ${ticketId},
      updated_at = NOW()
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    RETURNING *;
  `;

  const inboxId = `soc_inb_${randomUUID()}`;
  const alertBody = `[Escalated to ${targetRole} · ${ticketId}] ${String(mention.content || "")}`;
  await sql`
    INSERT INTO social_inbox_messages (
      id, tenant_slug, account_id, platform, message_type, external_thread_id,
      external_message_id, sender_handle, sender_name, body, direction, sentiment, status
    ) VALUES (
      ${inboxId}, ${tenantSlug}, 'listening', ${String(mention.platform || "x")}, 'mention',
      ${String(mention.external_id || id)}, ${`esc_${id}_${targetRole}`},
      ${String(mention.author_handle || "@unknown")}, ${String(mention.author_handle || "@unknown")},
      ${alertBody}, 'inbound', ${String(mention.sentiment || "negative")}, 'escalated'
    )
    ON CONFLICT (LOWER(tenant_slug), platform, external_message_id)
    DO UPDATE SET
      body = EXCLUDED.body,
      status = 'escalated',
      updated_at = NOW();
  `;

  return NextResponse.json({
    success: true,
    ticketId,
    escalatedToRole: targetRole,
    mention: updated,
  });
}
