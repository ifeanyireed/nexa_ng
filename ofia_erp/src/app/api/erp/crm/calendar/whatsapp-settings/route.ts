import { NextRequest, NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import {
  encryptVaultToken,
  ensureCrmCalendarTables,
  getEffectiveWhatsAppConfig,
  isCrmManagerRole,
  requireStrictCrmTenantSlug,
  resolveCrmCalendarActor,
  sendCrmWhatsAppReminder,
} from "@/lib/crm-calendar-db";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const tenantSlug = requireStrictCrmTenantSlug(request);
    if (!tenantSlug) {
      return NextResponse.json(
        { success: false, error: "tenant parameter is required for multi-tenant isolation" },
        { status: 400 }
      );
    }

    const sql = await getTenantSql(tenantSlug);
    await ensureCrmCalendarTables(sql, tenantSlug);

    const rows = await sql`
      SELECT enabled, phone_number_id, waba_id,
             (COALESCE(access_token_encrypted, '') <> '') AS has_token,
             template_name, template_language, default_country_code, updated_at
      FROM crm_whatsapp_settings
      WHERE LOWER(tenant_slug) = ${tenantSlug}
      LIMIT 1;
    `;
    const row = rows?.[0] || null;
    const effective = await getEffectiveWhatsAppConfig(sql, tenantSlug);
    const envConfigured = Boolean(
      (process.env.WHATSAPP_CLOUD_TOKEN || process.env.WHATSAPP_ACCESS_TOKEN || "").trim() &&
      (process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim()
    );

    return NextResponse.json({
      success: true,
      config: {
        configured: effective.configured,
        source: effective.source,
        enabled: row ? Boolean(row.enabled) : false,
        phoneNumberId: String(row?.phone_number_id || ""),
        wabaId: String(row?.waba_id || ""),
        hasAccessToken: Boolean(row?.has_token),
        envConfigured,
        templateName: String(row?.template_name || ""),
        templateLanguage: String(row?.template_language || "en_US"),
        defaultCountryCode: String(row?.default_country_code || "234"),
      },
    });
  } catch (err: any) {
    console.error("[CRM WhatsApp Settings GET] Error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to load WhatsApp settings: " + err.message },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const tenantSlug = requireStrictCrmTenantSlug(request, body);
    if (!tenantSlug) {
      return NextResponse.json(
        { success: false, error: "tenant parameter is required for multi-tenant isolation" },
        { status: 400 }
      );
    }

    const sql = await getTenantSql(tenantSlug);
    await ensureCrmCalendarTables(sql, tenantSlug);
    const actor = await resolveCrmCalendarActor(request, sql, tenantSlug, body);
    if (!isCrmManagerRole(actor.role)) {
      return NextResponse.json(
        { success: false, error: "Only admin, MD, GM, manager, or marketer roles can configure WhatsApp reminders" },
        { status: 403 }
      );
    }

    const existingRows = await sql`
      SELECT access_token_encrypted FROM crm_whatsapp_settings
      WHERE LOWER(tenant_slug) = ${tenantSlug}
      LIMIT 1;
    `;
    const existingEncrypted = String(existingRows?.[0]?.access_token_encrypted || "");
    const newPlainToken = String(body.accessToken || "").trim();
    const encryptedToken = newPlainToken ? encryptVaultToken(newPlainToken) : existingEncrypted;

    const enabled = Boolean(body.enabled);
    const phoneNumberId = String(body.phoneNumberId || "").trim();
    const wabaId = String(body.wabaId || "").trim();
    const templateName = String(body.templateName || "").trim();
    const templateLanguage = String(body.templateLanguage || "en_US").trim() || "en_US";
    const defaultCountryCode = String(body.defaultCountryCode || "234").replace(/\D/g, "") || "234";

    await sql`
      INSERT INTO crm_whatsapp_settings (
        tenant_slug, tenant_id, enabled, phone_number_id, waba_id,
        access_token_encrypted, template_name, template_language,
        default_country_code, updated_by, updated_at
      ) VALUES (
        ${tenantSlug}, '', ${enabled}, ${phoneNumberId}, ${wabaId},
        ${encryptedToken}, ${templateName}, ${templateLanguage},
        ${defaultCountryCode}, ${actor.id || actor.email || ""}, NOW()
      )
      ON CONFLICT (tenant_slug) DO UPDATE SET
        enabled = EXCLUDED.enabled,
        phone_number_id = EXCLUDED.phone_number_id,
        waba_id = EXCLUDED.waba_id,
        access_token_encrypted = EXCLUDED.access_token_encrypted,
        template_name = EXCLUDED.template_name,
        template_language = EXCLUDED.template_language,
        default_country_code = EXCLUDED.default_country_code,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW();
    `;

    const effective = await getEffectiveWhatsAppConfig(sql, tenantSlug);
    return NextResponse.json({
      success: true,
      configured: effective.configured,
      source: effective.source,
      message: "WhatsApp reminder settings saved.",
    });
  } catch (err: any) {
    console.error("[CRM WhatsApp Settings PUT] Error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to save WhatsApp settings: " + err.message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const tenantSlug = requireStrictCrmTenantSlug(request, body);
    if (!tenantSlug) {
      return NextResponse.json(
        { success: false, error: "tenant parameter is required for multi-tenant isolation" },
        { status: 400 }
      );
    }

    const sql = await getTenantSql(tenantSlug);
    await ensureCrmCalendarTables(sql, tenantSlug);
    const actor = await resolveCrmCalendarActor(request, sql, tenantSlug, body);
    if (!isCrmManagerRole(actor.role)) {
      return NextResponse.json(
        { success: false, error: "Insufficient permissions to send test WhatsApp reminders" },
        { status: 403 }
      );
    }

    const testPhone = String(body.testPhone || "").trim();
    if (!testPhone) {
      return NextResponse.json({ success: false, error: "testPhone is required" }, { status: 400 });
    }

    const res = await sendCrmWhatsAppReminder(sql, tenantSlug, {
      toPhone: testPhone,
      title: "Test CRM Sales Reminder",
      startAt: new Date(Date.now() + 30 * 60_000),
      companyOrContact: "Ofia ERP Verification",
      notes: "Your WhatsApp Cloud API reminder channel is connected and working.",
    });

    if (!res.sent) {
      return NextResponse.json(
        { success: false, error: res.error || "WhatsApp test failed", notConfigured: Boolean(res.notConfigured) },
        { status: res.notConfigured ? 400 : 502 }
      );
    }

    return NextResponse.json({
      success: true,
      messageId: res.messageId,
      message: "Test WhatsApp reminder sent successfully!",
    });
  } catch (err: any) {
    console.error("[CRM WhatsApp Settings POST] Error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to send test WhatsApp: " + err.message },
      { status: 500 }
    );
  }
}
