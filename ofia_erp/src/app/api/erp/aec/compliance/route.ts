import { NextResponse } from "next/server";
import { newAecId, resolveAecTenant } from "@/lib/aec-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAecTenant(request, undefined, "aec_compliance");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const url = new URL(request.url);
  const projectId = (url.searchParams.get("projectId") || "").trim();

  const [permits, licenses] = await Promise.all([
    sql`
      SELECT pm.*, p.code AS project_code, p.title AS project_title
      FROM aec_permits pm
      LEFT JOIN aec_projects p ON p.id = pm.project_id AND LOWER(p.tenant_slug) = LOWER(pm.tenant_slug)
      WHERE LOWER(pm.tenant_slug) = ${tenantSlug}
        AND (${projectId === ""} OR pm.project_id = ${projectId})
      ORDER BY pm.created_at DESC;
    `,
    sql`
      SELECT * FROM aec_practice_licenses
      WHERE LOWER(tenant_slug) = ${tenantSlug}
      ORDER BY expiry_date ASC NULLS LAST;
    `,
  ]);

  return NextResponse.json({ success: true, permits: permits || [], licenses: licenses || [] });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_compliance");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  if (body.kind === "license") {
    const bodyName = String(body.bodyName || "").trim();
    const licenseNo = String(body.licenseOrPolicyNo || "").trim();
    if (!bodyName || !licenseNo) {
      return NextResponse.json({ success: false, error: "bodyName and licenseOrPolicyNo are required" }, { status: 400 });
    }
    const [created] = await sql`
      INSERT INTO aec_practice_licenses (
        id, tenant_slug, tenant_id, holder_type, employee_id, body_name,
        license_or_policy_no, seal_code, issued_at, expiry_date, document_url, status
      ) VALUES (
        ${newAecId("aec_lic")}, ${tenantSlug}, ${tenantSlug}, ${String(body.holderType || "firm")},
        ${String(body.employeeId || "")}, ${bodyName}, ${licenseNo}, ${String(body.sealCode || "")},
        ${body.issuedAt || null}, ${body.expiryDate || null}, ${String(body.documentUrl || "")}, 'active'
      )
      RETURNING *;
    `;
    return NextResponse.json({ success: true, license: created }, { status: 201 });
  }

  const projectId = String(body.projectId || "").trim();
  const authorityName = String(body.authorityName || "").trim();
  const permitType = String(body.permitType || "").trim();
  if (!projectId || !authorityName || !permitType) {
    return NextResponse.json(
      { success: false, error: "projectId, authorityName, and permitType are required" },
      { status: 400 }
    );
  }

  const [created] = await sql`
    INSERT INTO aec_permits (
      id, tenant_slug, tenant_id, project_id, authority_name, permit_type,
      ref_no, submitted_at, query_notes, expiry_date, document_url, status
    ) VALUES (
      ${newAecId("aec_prm")}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${authorityName},
      ${permitType}, ${String(body.refNo || "")}, ${body.submittedAt || null},
      ${String(body.queryNotes || "")}, ${body.expiryDate || null},
      ${String(body.documentUrl || "")}, ${String(body.status || "submitted")}
    )
    RETURNING *;
  `;
  return NextResponse.json({ success: true, permit: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_compliance");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const id = String(body.id || "").trim();
  const status = String(body.status || "").trim();
  if (!id || !status) return NextResponse.json({ success: false, error: "id and status are required" }, { status: 400 });

  if (body.kind === "license") {
    const [updated] = await sql`
      UPDATE aec_practice_licenses SET status = ${status}, updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
      RETURNING *;
    `;
    if (!updated) return NextResponse.json({ success: false, error: "License not found" }, { status: 404 });
    return NextResponse.json({ success: true, license: updated });
  }

  const [updated] = await sql`
    UPDATE aec_permits
    SET status = ${status},
        approved_at = CASE WHEN ${status === "approved"} THEN CURRENT_DATE ELSE approved_at END,
        query_notes = COALESCE(${body.queryNotes ?? null}, query_notes),
        updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
    RETURNING *;
  `;
  if (!updated) return NextResponse.json({ success: false, error: "Permit not found" }, { status: 404 });
  return NextResponse.json({ success: true, permit: updated });
}
