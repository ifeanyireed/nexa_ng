import { NextResponse } from "next/server";
import {
  canPerformAecRole,
  computeMilestoneAmounts,
  newAecId,
  resolveAecActor,
  resolveAecTenant,
} from "@/lib/aec-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAecTenant(request, undefined, "aec_fees");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const url = new URL(request.url);
  const projectId = (url.searchParams.get("projectId") || "").trim();

  const rows = await sql`
    SELECT m.*, p.title AS project_title, p.code AS project_code, p.client_name
    FROM aec_fee_milestones m
    LEFT JOIN aec_projects p ON p.id = m.project_id AND LOWER(p.tenant_slug) = LOWER(m.tenant_slug)
    WHERE LOWER(m.tenant_slug) = ${tenantSlug}
      AND (${projectId === ""} OR m.project_id = ${projectId})
    ORDER BY m.created_at DESC;
  `;

  return NextResponse.json({
    success: true,
    milestones: (rows || []).map((m: any) => ({
      id: m.id,
      projectId: m.project_id,
      projectTitle: m.project_title || "",
      projectCode: m.project_code || "",
      clientName: m.client_name || "",
      stageId: m.stage_id || "",
      label: m.label,
      calculationBasis: m.calculation_basis,
      amount: Number(m.amount || 0),
      vatRate: Number(m.vat_rate || 7.5),
      vatAmount: Number(m.vat_amount || 0),
      whtRate: Number(m.wht_rate || 5),
      whtAmount: Number(m.wht_amount || 0),
      retentionAmount: Number(m.retention_amount || 0),
      netReceivable: Number(m.net_receivable || 0),
      status: m.status,
      accountingInvoiceId: m.accounting_invoice_id || "",
      invoicedAt: m.invoiced_at,
    })),
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_fees");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  if (!canPerformAecRole(actor, ["admin", "md", "general_manager", "manager", "accountant", "accounts_receivable"])) {
    return NextResponse.json({ success: false, error: "Insufficient permissions" }, { status: 403 });
  }

  const projectId = String(body.projectId || "").trim();
  const label = String(body.label || "").trim();
  if (!projectId || !label) {
    return NextResponse.json({ success: false, error: "projectId and label are required" }, { status: 400 });
  }

  const calc = computeMilestoneAmounts({
    amount: Number(body.amount || 0),
    vatRate: body.vatRate !== undefined ? Number(body.vatRate) : 7.5,
    whtRate: body.whtRate !== undefined ? Number(body.whtRate) : 5.0,
    retentionAmount: Number(body.retentionAmount || 0),
  });

  const [created] = await sql`
    INSERT INTO aec_fee_milestones (
      id, tenant_slug, tenant_id, project_id, stage_id, label, calculation_basis,
      amount, vat_rate, vat_amount, wht_rate, wht_amount, retention_amount, net_receivable, status
    ) VALUES (
      ${newAecId("aec_fee")}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${String(body.stageId || "")},
      ${label}, ${String(body.calculationBasis || "lump_sum")},
      ${calc.amount}, ${calc.vatRate}, ${calc.vatAmount}, ${calc.whtRate}, ${calc.whtAmount},
      ${calc.retentionAmount}, ${calc.netReceivable}, ${String(body.status || "ready_to_bill")}
    )
    RETURNING *;
  `;

  return NextResponse.json({ success: true, milestone: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_fees");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const id = String(body.id || "").trim();
  if (!id) return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });

  const [updated] = await sql`
    UPDATE aec_fee_milestones
    SET status = COALESCE(${body.status ?? null}, status),
        updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
    RETURNING *;
  `;
  if (!updated) return NextResponse.json({ success: false, error: "Milestone not found" }, { status: 404 });
  return NextResponse.json({ success: true, milestone: updated });
}
