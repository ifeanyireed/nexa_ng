import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";
import { getSocialAdapter } from "@/lib/social-adapters";
import { decryptSocialToken } from "@/lib/social-vault";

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
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const tenantRes = await resolveSocialTenant(request, body, "social_inbox");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_inbox")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const replyText = String(body.text || "").trim();
  if (!replyText) {
    return NextResponse.json({ success: false, error: "Reply text is required." }, { status: 400 });
  }

  const rows = await sql`
    SELECT *
    FROM social_inbox_messages
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    LIMIT 1;
  `;
  if (!rows || rows.length === 0) {
    return NextResponse.json({ success: false, error: "Inbox message not found" }, { status: 404 });
  }
  const msg = rows[0];

  let externalDeliveryError = "";
  let externalReplyId = `out_${randomUUID()}`;

  if (msg.account_id) {
    try {
      const accRows = await sql`
        SELECT platform, access_token_enc
        FROM social_accounts
        WHERE id = ${msg.account_id}
          AND LOWER(tenant_slug) = ${tenantSlug}
        LIMIT 1;
      `;
      const acc = accRows?.[0];
      const adapter = acc ? getSocialAdapter(acc.platform) : null;
      if (acc?.access_token_enc && adapter?.replyToInboxItem) {
        const token = decryptSocialToken(acc.access_token_enc);
        const sent = await adapter.replyToInboxItem(
          token,
          String(msg.external_message_id),
          replyText
        );
        if (sent?.externalMessageId) externalReplyId = sent.externalMessageId;
      }
    } catch (err: any) {
      externalDeliveryError = String(err?.message || "Platform delivery error");
    }
  }

  const [outbound] = await sql`
    INSERT INTO social_inbox_messages (
      id, tenant_slug, account_id, platform, message_type, external_thread_id,
      external_message_id, sender_handle, sender_name, body, direction, status, assigned_to_user_id
    ) VALUES (
      ${`soc_out_${randomUUID()}`}, ${tenantSlug}, ${msg.account_id || ""},
      ${msg.platform}, ${msg.message_type}, ${msg.external_thread_id || msg.sender_handle || ""},
      ${externalReplyId}, ${msg.sender_handle || ""}, ${actor.name || "Agent"},
      ${replyText}, 'outbound', 'resolved', ${actor.id}
    )
    RETURNING *;
  `;

  const nextStatus = body.resolve ? "resolved" : "in_progress";
  await sql`
    UPDATE social_inbox_messages
    SET status = ${nextStatus}, replied_at = NOW(), updated_at = NOW()
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug};
  `;

  return NextResponse.json({
    success: true,
    outbound,
    externalDeliveryError: externalDeliveryError || undefined,
  });
}
