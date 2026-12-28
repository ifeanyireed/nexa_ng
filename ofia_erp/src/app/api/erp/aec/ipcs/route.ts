import { NextResponse } from "next/server";
import {
  canPerformAecRole,
  computeIpcAmounts,
  newAecId,
  nextAecSequence,
  resolveAecActor,
  resolveAecTenant,
} from "@/lib/aec-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAecTenant(request, undefined, "aec_ipcs");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const url = new URL(request.url);
  const projectId = (url.searchParams.get("projectId") || "").trim();

  const rows = await sql`
    SELECT i.*, p.code AS project_code, p.title AS project_title
    FROM aec_ipcs i
    LEFT JOIN aec_projects p ON p.id = i.project_id AND LOWER(p.tenant_slug) = LOWER(i.tenant_slug)
    WHERE LOWER(i.tenant_slug) = ${tenantSlug}
      AND (${projectId === ""} OR i.project_id = ${projectId})
    ORDER BY i.created_at DESC;
  `;

  return NextResponse.json({
    success: true,
    ipcs: (rows || []).map((r: any) => ({
      id: r.id,
      projectId: r.project_id,
      projectCode: r.project_code || "",
      projectTitle: r.project_title || "",
      ipcNumber: r.ipc_number,
      contractorName: r.contractor_name,
      valuationPeriodStart: r.valuation_period_start,
      valuationPeriodEnd: r.valuation_period_end,
      grossValuation: Number(r.gross_valuation || 0),
      previousCertified: Number(r.previous_certified || 0),
      retentionPct: Number(r.retention_pct || 5),
      retentionDeducted: Number(r.retention_deducted || 0),
      advanceRecovery: Number(r.advance_recovery || 0),
      vatAmount: Number(r.vat_amount || 0),
      whtAmount: Number(r.wht_amount || 0),
      netPayable: Number(r.net_payable || 0),
      qsVerifiedBy: r.qs_verified_by || "",
      qsVerifiedAt: r.qs_verified_at,
      principalCertifiedBy: r.principal_certified_by || "",
      principalCertifiedAt: r.principal_certified_at,
      status: r.status,
      createdAt: r.created_at,
    })),
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_ipcs");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const projectId = String(body.projectId || "").trim();
  const contractorName = String(body.contractorName || "").trim();
  if (!projectId || !contractorName) {
    return NextResponse.json({ success: false, error: "projectId and contractorName are required" }, { status: 400 });
  }

  const calc = computeIpcAmounts({
    grossValuation: Number(body.grossValuation || 0),
    previousCertified: Number(body.previousCertified || 0),
    retentionPct: body.retentionPct !== undefined ? Number(body.retentionPct) : 5,
    advanceRecovery: Number(body.advanceRecovery || 0),
    vatRate: body.vatRate !== undefined ? Number(body.vatRate) : 7.5,
    whtRate: body.whtRate !== undefined ? Number(body.whtRate) : 5,
  });

  const ipcNumber = String(body.ipcNumber || (await nextAecSequence(sql, tenantSlug, projectId, "ipc", "IPC")));

  const [created] = await sql`
    INSERT INTO aec_ipcs (
      id, tenant_slug, tenant_id, project_id, ipc_number, contractor_name,
      valuation_period_start, valuation_period_end, gross_valuation, previous_certified,
      retention_pct, retention_deducted, advance_recovery, vat_amount, wht_amount, net_payable, status
    ) VALUES (
      ${newAecId("aec_ipc")}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${ipcNumber}, ${contractorName},
      ${body.valuationPeriodStart || null}, ${body.valuationPeriodEnd || null},
      ${calc.grossValuation}, ${calc.previousCertified}, ${calc.retentionPct},
      ${calc.retentionDeducted}, ${calc.advanceRecovery}, ${calc.vatAmount}, ${calc.whtAmount}, ${calc.netPayable},
      'submitted'
    )
    RETURNING *;
  `;
  return NextResponse.json({ success: true, ipc: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_ipcs");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  const id = String(body.id || "").trim();
  const nextStatus = String(body.status || "").trim();
  if (!id || !nextStatus) {
    return NextResponse.json({ success: false, error: "id and status are required" }, { status: 400 });
  }

  const rows = await sql`
    SELECT * FROM aec_ipcs WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id} LIMIT 1;
  `;
  if (!rows || rows.length === 0) {
    return NextResponse.json({ success: false, error: "IPC not found" }, { status: 404 });
  }
  const existing = rows[0];

  if (nextStatus === "qs_verified") {
    if (!canPerformAecRole(actor, ["admin", "md", "general_manager", "manager", "accountant"])) {
      return NextResponse.json({ success: false, error: "Insufficient permissions for QS verification" }, { status: 403 });
    }
    const [updated] = await sql`
      UPDATE aec_ipcs
      SET status = 'qs_verified', qs_verified_by = ${actor.name}, qs_verified_at = NOW(), updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
      RETURNING *;
    `;
    return NextResponse.json({ success: true, ipc: updated });
  }

  if (nextStatus === "certified") {
    if (!existing.qs_verified_by) {
      return NextResponse.json(
        {
          success: false,
          error: "IPC must pass QS verification before Principal certification.",
          code: "IPC_QS_VERIFICATION_REQUIRED",
        },
        { status: 409 }
      );
    }
    if (!canPerformAecRole(actor, ["admin", "md", "general_manager"])) {
      return NextResponse.json({ success: false, error: "Only Admin, MD, or GM can certify IPCs" }, { status: 403 });
    }
    const [updated] = await sql`
      UPDATE aec_ipcs
      SET status = 'certified', principal_certified_by = ${actor.name}, principal_certified_at = NOW(), updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
      RETURNING *;
    `;
    return NextResponse.json({ success: true, ipc: updated });
  }

  if (nextStatus === "paid" && existing.status !== "certified") {
    return NextResponse.json(
      { success: false, error: "IPC must be certified before marking as paid." },
      { status: 409 }
    );
  }

  const [updated] = await sql`
    UPDATE aec_ipcs SET status = ${nextStatus}, updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
    RETURNING *;
  `;
  return NextResponse.json({ success: true, ipc: updated });
}
