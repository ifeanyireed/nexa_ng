import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveVoiceTenant,
  resolveVoiceActor,
  canAccessVoiceSubModule,
} from "@/lib/voice-db";

export const dynamic = "force-dynamic";

function mapKnowledgeRow(r: any) {
  return {
    id: String(r.id),
    tenantSlug: String(r.tenant_slug),
    agentId: String(r.agent_id || ""),
    title: String(r.title || ""),
    sourceType: String(r.source_type || "faq"),
    contentText: String(r.content_text || ""),
    documentUrl: String(r.document_url || ""),
    metadata:
      r.metadata_json && typeof r.metadata_json === "object"
        ? r.metadata_json
        : {},
    lastSyncedAt: r.last_synced_at ? new Date(r.last_synced_at).toISOString() : null,
    approvedBy: String(r.approved_by || ""),
    isActive: Boolean(r.is_active),
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
  };
}

export async function GET(request: Request) {
  const tenantRes = await resolveVoiceTenant(request, undefined, "voice_knowledge");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveVoiceActor(request, sql, tenantSlug);
  if (!canAccessVoiceSubModule(actor, "voice_knowledge")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const agentId = (url.searchParams.get("agentId") || "").trim();

  const rows = await sql`
    SELECT *
    FROM voice_knowledge_sources
    WHERE LOWER(tenant_slug) = ${tenantSlug}
      AND (${agentId} = '' OR agent_id = ${agentId} OR agent_id = '')
    ORDER BY created_at DESC;
  `;

  return NextResponse.json({
    success: true,
    sources: (rows || []).map(mapKnowledgeRow),
  });
}

export async function POST(request: Request) {
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const tenantRes = await resolveVoiceTenant(request, body, "voice_knowledge");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveVoiceActor(request, sql, tenantSlug, body);
  if (!canAccessVoiceSubModule(actor, "voice_knowledge")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const agentId = String(body.agentId || "").trim();
  const approvedBy = actor.name || actor.email || "Admin";

  if (body.action === "sync_shop_catalog") {
    let items: any[] = [];
    try {
      items = await sql`
        SELECT sku, product_name, category, unit_price, current_stock
        FROM shop_inventory
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND current_stock > 0
        ORDER BY product_name ASC
        LIMIT 100;
      `;
    } catch {}

    const lines =
      items.length > 0
        ? items.map(
            (i) =>
              `- ${String(i.product_name)} (SKU: ${String(i.sku)} | Price: NGN ${Number(
                i.unit_price || 0
              ).toLocaleString()} | In Stock: ${Number(i.current_stock || 0)})`
          )
        : ["No active in-stock Shop inventory items found at sync time."];

    const contentText = `Approved Live Shop Catalog (${items.length} in-stock items):\n${lines.join("\n")}`;

    const existing = await sql`
      SELECT id
      FROM voice_knowledge_sources
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND source_type = 'shop_catalog'
        AND agent_id = ${agentId}
      LIMIT 1;
    `;

    if (existing && existing.length > 0) {
      const [updated] = await sql`
        UPDATE voice_knowledge_sources
        SET
          content_text = ${contentText},
          metadata_json = ${JSON.stringify({ itemCount: items.length })}::jsonb,
          last_synced_at = NOW(),
          approved_by = ${approvedBy},
          is_active = TRUE,
          updated_at = NOW()
        WHERE id = ${String(existing[0].id)}
          AND LOWER(tenant_slug) = ${tenantSlug}
        RETURNING *;
      `;
      return NextResponse.json({ success: true, source: mapKnowledgeRow(updated), itemCount: items.length });
    }

    const id = `vkb_${randomUUID()}`;
    const [created] = await sql`
      INSERT INTO voice_knowledge_sources (
        id, tenant_slug, agent_id, title, source_type, content_text,
        metadata_json, last_synced_at, approved_by, is_active
      ) VALUES (
        ${id}, ${tenantSlug}, ${agentId}, 'Live Shop Inventory Catalog', 'shop_catalog',
        ${contentText}, ${JSON.stringify({ itemCount: items.length })}::jsonb,
        NOW(), ${approvedBy}, TRUE
      )
      RETURNING *;
    `;
    return NextResponse.json({ success: true, source: mapKnowledgeRow(created), itemCount: items.length });
  }

  if (body.action === "sync_service_menu") {
    let services: any[] = [];
    try {
      services = await sql`
        SELECT id, title, category, price, duration_minutes
        FROM shop_services
        WHERE LOWER(tenant_slug) = ${tenantSlug}
        ORDER BY title ASC
        LIMIT 100;
      `;
    } catch {}

    const lines =
      services.length > 0
        ? services.map(
            (s) =>
              `- ${String(s.title)} (${String(s.category || "Service")} | Price: NGN ${Number(
                s.price || 0
              ).toLocaleString()} | Duration: ${Number(s.duration_minutes || 30)} mins)`
          )
        : ["No active Shop services found at sync time."];

    const contentText = `Approved Service Menu (${services.length} services):\n${lines.join("\n")}`;

    const existing = await sql`
      SELECT id
      FROM voice_knowledge_sources
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND source_type = 'service_menu'
        AND agent_id = ${agentId}
      LIMIT 1;
    `;

    if (existing && existing.length > 0) {
      const [updated] = await sql`
        UPDATE voice_knowledge_sources
        SET
          content_text = ${contentText},
          metadata_json = ${JSON.stringify({ serviceCount: services.length })}::jsonb,
          last_synced_at = NOW(),
          approved_by = ${approvedBy},
          is_active = TRUE,
          updated_at = NOW()
        WHERE id = ${String(existing[0].id)}
          AND LOWER(tenant_slug) = ${tenantSlug}
        RETURNING *;
      `;
      return NextResponse.json({ success: true, source: mapKnowledgeRow(updated), itemCount: services.length });
    }

    const id = `vkb_${randomUUID()}`;
    const [created] = await sql`
      INSERT INTO voice_knowledge_sources (
        id, tenant_slug, agent_id, title, source_type, content_text,
        metadata_json, last_synced_at, approved_by, is_active
      ) VALUES (
        ${id}, ${tenantSlug}, ${agentId}, 'Live Service & Booking Menu', 'service_menu',
        ${contentText}, ${JSON.stringify({ serviceCount: services.length })}::jsonb,
        NOW(), ${approvedBy}, TRUE
      )
      RETURNING *;
    `;
    return NextResponse.json({ success: true, source: mapKnowledgeRow(created), itemCount: services.length });
  }

  const title = String(body.title || "").trim();
  const contentText = String(body.contentText || "").trim();
  if (!title || !contentText) {
    return NextResponse.json(
      { success: false, error: "title and contentText are required" },
      { status: 400 }
    );
  }

  const id = `vkb_${randomUUID()}`;
  const [created] = await sql`
    INSERT INTO voice_knowledge_sources (
      id, tenant_slug, agent_id, title, source_type, content_text,
      document_url, approved_by, is_active
    ) VALUES (
      ${id}, ${tenantSlug}, ${agentId}, ${title},
      ${String(body.sourceType || "faq")}, ${contentText},
      ${String(body.documentUrl || "")}, ${approvedBy}, ${body.isActive !== false}
    )
    RETURNING *;
  `;

  return NextResponse.json({ success: true, source: mapKnowledgeRow(created) });
}
