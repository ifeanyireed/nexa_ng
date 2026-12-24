import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";
import { enforceLeadQuota } from "@/lib/subscription-enforcer";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  let body: any = {};
  try {
    body = await request.json();
  } catch {}

  const tenantRes = await resolveSocialTenant(request, body, "social_inbox");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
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

  if (msg.crm_lead_id) {
    return NextResponse.json({
      success: true,
      alreadyConverted: true,
      leadId: String(msg.crm_lead_id),
    });
  }

  await sql`
    CREATE TABLE IF NOT EXISTS crm_leads (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      name VARCHAR(191) NOT NULL,
      company VARCHAR(191) DEFAULT '',
      email VARCHAR(191) DEFAULT '',
      phone VARCHAR(100) DEFAULT '',
      source VARCHAR(100) DEFAULT 'Social Inbox',
      score INT DEFAULT 85,
      status VARCHAR(50) DEFAULT 'CURIOUS',
      owner VARCHAR(191) DEFAULT '',
      assigned_rep VARCHAR(191) DEFAULT '',
      value VARCHAR(100) DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
  `;

  const [countRow] = await sql`
    SELECT COUNT(*)::int AS cnt
    FROM crm_leads
    WHERE LOWER(tenant_slug) = ${tenantSlug}
      AND DATE_TRUNC('month', created_at) = DATE_TRUNC('month', NOW());
  `;
  const quotaCheck = await enforceLeadQuota(
    tenantSlug,
    Number(countRow?.cnt || 0),
    1
  );
  if (!quotaCheck.allowed) {
    return NextResponse.json(
      { success: false, code: quotaCheck.code, error: quotaCheck.error },
      { status: quotaCheck.status }
    );
  }

  const leadId = `lead_${randomUUID()}`;
  const leadName = String(body.name || msg.sender_name || msg.sender_handle || "Social Prospect").trim();
  const leadEmail = String(body.email || "").trim();
  const leadPhone = String(body.phone || "").trim();
  const leadCompany = String(body.company || "").trim();
  const assignedCloser = String(body.assignedCloser || actor.name || actor.email || "").trim();
  const assignedCloserId = String(body.assignedCloserId || actor.id || "").trim();
  const source = `social_${String(msg.platform || "dm").toLowerCase()}`;
  const notes = `Converted from Social Inbox (${msg.platform} ${msg.message_type}): "${String(msg.body || "").slice(0, 500)}"`;

  const [lead] = await sql`
    INSERT INTO crm_leads (
      id, tenant_slug, name, company, email, phone, source, score, status, owner, assigned_rep, notes
    ) VALUES (
      ${leadId}, ${tenantSlug}, ${leadName}, ${leadCompany}, ${leadEmail}, ${leadPhone},
      ${source}, 85, 'CURIOUS', ${assignedCloser}, ${assignedCloser}, ${notes}
    )
    RETURNING *;
  `;

  await sql`
    UPDATE social_inbox_messages
    SET
      crm_lead_id = ${leadId},
      assigned_to_user_id = ${assignedCloserId},
      status = CASE WHEN status = 'open' THEN 'in_progress' ELSE status END,
      updated_at = NOW()
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug};
  `;

  return NextResponse.json({
    success: true,
    leadId,
    lead,
  });
}
