import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import { ensureVoiceTables, VOICE_VERTICALS } from "@/lib/voice-db";
import { VOICE_TEMPLATES } from "@/lib/voice-templates";
import { checkHealthcareClinicalGuardrail, executeVoiceErpTool } from "@/lib/voice-tools";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ vertical: string }> }
) {
  const { vertical: rawVertical } = await params;
  const vertical = (rawVertical || "").toLowerCase().trim();

  if (!(VOICE_VERTICALS as readonly string[]).includes(vertical)) {
    return NextResponse.json(
      { success: false, error: `Unsupported demo vertical '${vertical}'.` },
      { status: 400 }
    );
  }

  let body: any = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const url = new URL(request.url);
  const rawTenant = (
    request.headers.get("x-tenant-slug") ||
    url.searchParams.get("tenant") ||
    body?.tenantSlug ||
    ""
  )
    .toLowerCase()
    .trim();
  const hasTenant = Boolean(rawTenant && rawTenant !== "default");

  const template =
    VOICE_TEMPLATES.find((t) => t.vertical === vertical) || VOICE_TEMPLATES[0];

  if (body.action === "capture_lead") {
    const prospectName = String(body.prospectName || "").trim();
    const prospectPhone = String(body.prospectPhone || "").trim();
    if (!prospectName || !prospectPhone) {
      return NextResponse.json(
        { success: false, error: "prospectName and prospectPhone are required" },
        { status: 400 }
      );
    }

    if (!hasTenant) {
      return NextResponse.json({
        success: true,
        previewOnly: true,
        message: "Demo request captured in preview mode.",
      });
    }

    const sql = await getTenantSql(rawTenant);
    await ensureVoiceTables(sql, rawTenant);

    const leadId = `lead_${randomUUID()}`;
    try {
      await sql`
        CREATE TABLE IF NOT EXISTS crm_leads (
          id VARCHAR(191) PRIMARY KEY,
          tenant_slug VARCHAR(191) NOT NULL,
          tenant_id VARCHAR(191) DEFAULT '',
          name VARCHAR(191) NOT NULL,
          company VARCHAR(191) DEFAULT '',
          email VARCHAR(191) DEFAULT '',
          phone VARCHAR(100) DEFAULT '',
          source VARCHAR(100) DEFAULT 'Voice Demo',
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
      await sql`
        INSERT INTO crm_leads (
          id, tenant_slug, name, company, email, phone, source, score, status, notes
        ) VALUES (
          ${leadId}, ${rawTenant}, ${prospectName}, ${String(body.prospectCompany || "")},
          ${String(body.prospectEmail || "")}, ${prospectPhone},
          ${`voice_demo_${vertical}`}, 90, 'QUALIFIED',
          ${`Interactive Voice AI Demo (${template.name})`}
        );
      `;
    } catch {}

    const demoId = `vdemo_${randomUUID()}`;
    await sql`
      INSERT INTO voice_demo_sessions (
        id, tenant_slug, vertical, prospect_name, prospect_company,
        prospect_phone, prospect_email, transcript_json, crm_lead_id
      ) VALUES (
        ${demoId}, ${rawTenant}, ${vertical}, ${prospectName},
        ${String(body.prospectCompany || "")}, ${prospectPhone},
        ${String(body.prospectEmail || "")},
        ${JSON.stringify(Array.isArray(body.transcript) ? body.transcript : [])}::jsonb,
        ${leadId}
      );
    `;

    return NextResponse.json({ success: true, demoId, leadId });
  }

  const message = String(body.message || "").trim();
  if (!message) {
    return NextResponse.json({ success: false, error: "message is required" }, { status: 400 });
  }

  if (vertical === "healthcare") {
    const guardrail = checkHealthcareClinicalGuardrail(message);
    if (guardrail.blocked) {
      return NextResponse.json({
        success: true,
        vertical,
        agentName: template.name,
        disclosure: template.defaultDisclosure,
        guardrailTriggered: true,
        toolTrace: ["clinical_guardrail_block", "transfer_human"],
        reply: `${guardrail.reason} I am connecting you to our licensed clinic desk right now.`,
      });
    }
  }

  const toolTrace: string[] = [];
  let reply = "";

  if (hasTenant) {
    try {
      const sql = await getTenantSql(rawTenant);
      await ensureVoiceTables(sql, rawTenant);

      if (vertical === "retail") {
        const res = await executeVoiceErpTool({
          sql,
          tenantSlug: rawTenant,
          toolName: "check_inventory",
          args: { query: message.split(" ").slice(0, 3).join(" ") },
        });
        toolTrace.push("check_inventory");
        reply =
          res.found > 0
            ? `I checked our live inventory and found ${res.items[0].productName} at ₦${Number(
                res.items[0].unitPriceNgn
              ).toLocaleString()} (${res.items[0].inStock} in stock). Would you like me to place an order or check delivery?`
            : `I checked our live Shop inventory for "${message}". Tell me the exact item or SKU you need and I can verify stock or connect you to a sales specialist.`;
      } else if (vertical === "hospitality") {
        const res = await executeVoiceErpTool({
          sql,
          tenantSlug: rawTenant,
          toolName: "check_room_availability",
          args: { roomType: "Deluxe Suite" },
        });
        toolTrace.push("check_room_availability");
        reply = res.isAvailable
          ? `Good news — our live reservation desk shows ${res.availableRooms} room(s) available for ${res.checkInDate}. Would you like me to confirm your booking and arrange airport pickup?`
          : `Our rooms for ${res.checkInDate} are currently full. Would you like me to check another date or transfer you to our front desk?`;
      } else if (vertical === "healthcare") {
        const res = await executeVoiceErpTool({
          sql,
          tenantSlug: rawTenant,
          toolName: "check_doctor_slots",
          args: { reason: message },
        });
        toolTrace.push("check_doctor_slots");
        reply = `We have open appointment slots at ${res.openSlots?.slice(0, 3).join(", ") || "09:00, 11:00, 14:00"}. Which time works best for your visit?`;
      } else if (vertical === "real_estate") {
        const res = await executeVoiceErpTool({
          sql,
          tenantSlug: rawTenant,
          toolName: "search_listings",
          args: { query: "" },
        });
        toolTrace.push("search_listings");
        reply =
          res.listings?.length > 0
            ? `We have ${res.listings.length} verified listing(s), including ${res.listings[0].title} at ₦${Number(
                res.listings[0].priceNgn
              ).toLocaleString()}. Would you like to book a physical inspection?`
            : `I can qualify your budget and preferred neighborhood right now and schedule a viewing with our property team.`;
      } else if (vertical === "logistics") {
        const res = await executeVoiceErpTool({
          sql,
          tenantSlug: rawTenant,
          toolName: "quote_delivery",
          args: { pickupZone: "Ikeja", dropoffZone: "Lekki", weightKg: 5 },
        });
        toolTrace.push("quote_delivery");
        reply = `Based on our approved dispatch tariff, a 5kg delivery from ${res.pickupZone} to ${res.dropoffZone} is estimated at ₦${Number(
          res.estimatedNgn
        ).toLocaleString()} (${res.etaWindow}). Shall I book a rider for pickup?`;
      } else {
        toolTrace.push("qualify_service_inquiry");
        reply = `Thank you! I can capture your company details and practice area requirement and schedule a consultation with our senior consultant.`;
      }
    } catch {}
  }

  if (!reply) {
    toolTrace.push(template.permittedTools[0] || "knowledge_lookup");
    reply = `[${template.name}] Thank you for your enquiry: "${message}". In live production, I query your approved ${vertical} ERP records in real time and can book, capture orders, or transfer to your team.`;
  }

  return NextResponse.json({
    success: true,
    vertical,
    agentName: template.name,
    disclosure: template.defaultDisclosure,
    guardrailTriggered: false,
    toolTrace,
    reply,
  });
}
