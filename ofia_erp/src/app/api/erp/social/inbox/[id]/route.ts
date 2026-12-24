import { NextResponse } from "next/server";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const tenantRes = await resolveSocialTenant(request, undefined, "social_inbox");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_inbox")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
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
  const threadKey = String(msg.external_thread_id || msg.sender_handle || "");
  const thread = threadKey
    ? await sql`
        SELECT id, direction, body, sender_name, sender_handle, created_at
        FROM social_inbox_messages
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND (external_thread_id = ${threadKey} OR sender_handle = ${msg.sender_handle})
        ORDER BY created_at ASC
        LIMIT 50;
      `
    : [msg];

  // Best-effort match against shop_orders
  let matchedOrders: any[] = [];
  const needle = `%${String(msg.sender_name || msg.sender_handle || "").replace(/[@%]/g, "").trim()}%`;
  if (needle.length > 2) {
    try {
      const orders = await sql`
        SELECT id, order_number, customer_name, total_amount, status, payment_status, created_at
        FROM shop_orders
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND (
            customer_name ILIKE ${needle}
            OR customer_phone ILIKE ${needle}
            OR customer_email ILIKE ${needle}
          )
        ORDER BY created_at DESC
        LIMIT 5;
      `;
      matchedOrders = (orders || []).map((o: any) => ({
        id: String(o.id),
        orderNumber: String(o.order_number),
        customerName: String(o.customer_name),
        totalAmount: String(o.total_amount),
        status: String(o.status),
        paymentStatus: String(o.payment_status),
        createdAt: o.created_at ? new Date(o.created_at).toISOString() : null,
      }));
    } catch {}
  }

  return NextResponse.json({
    success: true,
    message: msg,
    thread: (thread || []).map((t: any) => ({
      id: String(t.id),
      direction: String(t.direction),
      body: String(t.body),
      senderName: String(t.sender_name || t.sender_handle || ""),
      createdAt: t.created_at ? new Date(t.created_at).toISOString() : null,
    })),
    matchedOrders,
  });
}

export async function PATCH(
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

  const rows = await sql`
    UPDATE social_inbox_messages
    SET
      status = COALESCE(${body.status ?? null}, status),
      assigned_to_user_id = COALESCE(${body.assignedToUserId ?? null}, assigned_to_user_id),
      sentiment = COALESCE(${body.sentiment ?? null}, sentiment),
      shop_order_id = COALESCE(${body.shopOrderId ?? null}, shop_order_id),
      updated_at = NOW()
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    RETURNING *;
  `;

  if (!rows || rows.length === 0) {
    return NextResponse.json({ success: false, error: "Inbox message not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, message: rows[0] });
}
