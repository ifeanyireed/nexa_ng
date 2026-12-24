import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";

export const dynamic = "force-dynamic";

function mapInboxRow(r: any) {
  return {
    id: String(r.id),
    tenantSlug: String(r.tenant_slug),
    accountId: String(r.account_id || ""),
    platform: String(r.platform || ""),
    messageType: String(r.message_type || "dm"),
    externalThreadId: String(r.external_thread_id || ""),
    externalMessageId: String(r.external_message_id || ""),
    senderHandle: String(r.sender_handle || ""),
    senderName: String(r.sender_name || ""),
    body: String(r.body || ""),
    direction: String(r.direction || "inbound"),
    sentiment: String(r.sentiment || "neutral"),
    assignedToUserId: String(r.assigned_to_user_id || ""),
    status: String(r.status || "open"),
    crmLeadId: String(r.crm_lead_id || ""),
    shopOrderId: String(r.shop_order_id || ""),
    slaDueAt: r.sla_due_at ? new Date(r.sla_due_at).toISOString() : null,
    repliedAt: r.replied_at ? new Date(r.replied_at).toISOString() : null,
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
  };
}

export async function GET(request: Request) {
  const tenantRes = await resolveSocialTenant(request, undefined, "social_inbox");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_inbox")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const statusFilter = (url.searchParams.get("status") || "").trim();
  const platformFilter = (url.searchParams.get("platform") || "").trim().toLowerCase();
  const assignedToFilter = (url.searchParams.get("assignedTo") || "").trim();
  const isSalesCloser = actor.role === "sales_closer";

  try {
    const rows = await sql`
      SELECT *
      FROM social_inbox_messages
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND direction = 'inbound'
        AND (${statusFilter === ""} OR status = ${statusFilter})
        AND (${platformFilter === ""} OR LOWER(platform) = ${platformFilter})
        AND (
          ${!isSalesCloser || assignedToFilter === "all"}
          OR assigned_to_user_id = ''
          OR assigned_to_user_id = ${actor.id}
        )
      ORDER BY created_at DESC
      LIMIT 150;
    `;

    let assignees: Array<{ id: string; name: string; email: string; role: string }> = [];
    try {
      const users = await sql`
        SELECT id, name, email, role
        FROM "User"
        WHERE LOWER("tenantSlug") = ${tenantSlug}
          AND LOWER(role) IN ('sales_closer', 'marketer', 'manager', 'admin')
        ORDER BY name ASC
        LIMIT 50;
      `;
      assignees = (users || []).map((u: any) => ({
        id: String(u.id),
        name: String(u.name || u.email),
        email: String(u.email || ""),
        role: String(u.role || ""),
      }));
    } catch {}

    return NextResponse.json({
      success: true,
      tenantSlug,
      actorRole: actor.role,
      messages: (rows || []).map(mapInboxRow),
      assignees,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load social inbox" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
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

  const messageBody = String(body.body || "").trim();
  const senderHandle = String(body.senderHandle || "").trim();
  if (!messageBody || !senderHandle) {
    return NextResponse.json(
      { success: false, error: "senderHandle and body are required." },
      { status: 400 }
    );
  }

  const id = `soc_msg_${randomUUID()}`;
  const platform = String(body.platform || "whatsapp").toLowerCase().trim();
  const messageType = String(body.messageType || "dm").toLowerCase().trim();
  const externalMessageId = String(body.externalMessageId || `manual_${randomUUID()}`);

  const [created] = await sql`
    INSERT INTO social_inbox_messages (
      id, tenant_slug, account_id, platform, message_type, external_thread_id,
      external_message_id, sender_handle, sender_name, body, direction, sentiment, status
    ) VALUES (
      ${id}, ${tenantSlug}, ${String(body.accountId || "")}, ${platform}, ${messageType},
      ${String(body.externalThreadId || senderHandle)}, ${externalMessageId},
      ${senderHandle}, ${String(body.senderName || senderHandle)},
      ${messageBody}, 'inbound', ${String(body.sentiment || "neutral")}, 'open'
    )
    RETURNING *;
  `;

  return NextResponse.json({ success: true, message: mapInboxRow(created) });
}
