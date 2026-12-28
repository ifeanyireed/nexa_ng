import { NextResponse } from "next/server";
import {
  computeIpcAmounts,
  hashCollaboratorToken,
  newAecId,
  nextAecSequence,
  resolveAecTenant,
} from "@/lib/aec-db";

export const dynamic = "force-dynamic";

async function validateCollaboratorLink(sql: any, tenantSlug: string, rawToken: string) {
  const tokenHash = hashCollaboratorToken(rawToken);
  const rows = await sql`
    SELECT * FROM aec_external_links
    WHERE LOWER(tenant_slug) = ${tenantSlug}
      AND token_hash = ${tokenHash}
      AND revoked_at IS NULL
      AND expires_at > NOW()
    LIMIT 1;
  `;
  if (!rows || rows.length === 0) return null;
  await sql`
    UPDATE aec_external_links SET last_accessed_at = NOW()
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${rows[0].id};
  `.catch(() => null);
  return rows[0];
}

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const ctx = await resolveAecTenant(request, undefined, "aec_client_portal");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const { token } = await context.params;

  const link = await validateCollaboratorLink(sql, tenantSlug, token);
  if (!link) {
    return NextResponse.json({ success: false, error: "Collaborator link is invalid, expired, or revoked" }, { status: 403 });
  }

  const projectId = link.project_id;
  const [projRows, drawings, rfis, submittals] = await Promise.all([
    sql`SELECT id, code, title, discipline, current_stage, status, site_location FROM aec_projects WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${projectId} LIMIT 1;`,
    sql`SELECT id, drawing_no, title, discipline, current_revision, status FROM aec_drawings WHERE LOWER(tenant_slug) = ${tenantSlug} AND project_id = ${projectId} AND status IN ('shared', 'afc', 'as_built') ORDER BY updated_at DESC;`,
    sql`SELECT id, rfi_no, subject, status, due_date, response FROM aec_rfis WHERE LOWER(tenant_slug) = ${tenantSlug} AND project_id = ${projectId} ORDER BY created_at DESC LIMIT 30;`,
    sql`SELECT id, submittal_no, title, category, review_action, reviewer_notes FROM aec_submittals WHERE LOWER(tenant_slug) = ${tenantSlug} AND project_id = ${projectId} ORDER BY created_at DESC LIMIT 30;`,
  ]);

  return NextResponse.json({
    success: true,
    collaborator: {
      name: link.collaborator_name,
      type: link.collaborator_type,
      scope: link.scope_json || [],
      expiresAt: link.expires_at,
    },
    project: projRows?.[0] || null,
    drawings: drawings || [],
    rfis: rfis || [],
    submittals: submittals || [],
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_client_portal");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const { token } = await context.params;

  const link = await validateCollaboratorLink(sql, tenantSlug, token);
  if (!link) {
    return NextResponse.json({ success: false, error: "Collaborator link is invalid, expired, or revoked" }, { status: 403 });
  }

  const projectId = link.project_id;
  const action = String(body.action || "").trim();

  if (action === "rfi") {
    const subject = String(body.subject || "").trim();
    const question = String(body.question || "").trim();
    if (!subject || !question) {
      return NextResponse.json({ success: false, error: "subject and question are required" }, { status: 400 });
    }
    const rfiNo = await nextAecSequence(sql, tenantSlug, projectId, "rfi", "RFI");
    const [created] = await sql`
      INSERT INTO aec_rfis (
        id, tenant_slug, tenant_id, project_id, rfi_no, discipline, subject, question,
        raised_by_name, raised_by_type, status
      ) VALUES (
        ${newAecId("aec_rfi")}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${rfiNo},
        ${String(body.discipline || "architecture")}, ${subject}, ${question},
        ${link.collaborator_name}, ${link.collaborator_type}, 'open'
      )
      RETURNING *;
    `;
    return NextResponse.json({ success: true, rfi: created }, { status: 201 });
  }

  if (action === "submittal") {
    const title = String(body.title || "").trim();
    if (!title) return NextResponse.json({ success: false, error: "title is required" }, { status: 400 });
    const submittalNo = await nextAecSequence(sql, tenantSlug, projectId, "sub", "SUB");
    const [created] = await sql`
      INSERT INTO aec_submittals (
        id, tenant_slug, tenant_id, project_id, submittal_no, discipline, category,
        title, contractor_name, spec_ref, review_action
      ) VALUES (
        ${newAecId("aec_sub")}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${submittalNo},
        ${String(body.discipline || "architecture")}, ${String(body.category || "shop_drawing")},
        ${title}, ${link.collaborator_name}, ${String(body.specRef || "")}, 'pending'
      )
      RETURNING *;
    `;
    return NextResponse.json({ success: true, submittal: created }, { status: 201 });
  }

  if (action === "valuation") {
    const grossValuation = Number(body.grossValuation || 0);
    if (grossValuation <= 0) {
      return NextResponse.json({ success: false, error: "Positive grossValuation is required" }, { status: 400 });
    }
    const calc = computeIpcAmounts({
      grossValuation,
      previousCertified: Number(body.previousCertified || 0),
      retentionPct: 5,
    });
    const ipcNumber = await nextAecSequence(sql, tenantSlug, projectId, "ipc", "IPC");
    const [created] = await sql`
      INSERT INTO aec_ipcs (
        id, tenant_slug, tenant_id, project_id, ipc_number, contractor_name,
        gross_valuation, previous_certified, retention_pct, retention_deducted,
        advance_recovery, vat_amount, wht_amount, net_payable, status
      ) VALUES (
        ${newAecId("aec_ipc")}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${ipcNumber},
        ${link.collaborator_name}, ${calc.grossValuation}, ${calc.previousCertified},
        ${calc.retentionPct}, ${calc.retentionDeducted}, ${calc.advanceRecovery},
        ${calc.vatAmount}, ${calc.whtAmount}, ${calc.netPayable}, 'submitted'
      )
      RETURNING *;
    `;
    return NextResponse.json({ success: true, ipc: created }, { status: 201 });
  }

  return NextResponse.json({ success: false, error: "Unsupported collaborator action" }, { status: 400 });
}
