import { NextResponse } from "next/server";
import { canPerformAecRole, resolveAecActor, resolveAecTenant } from "@/lib/aec-db";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await resolveAecTenant(request, undefined, "aec_projects");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const { id } = await context.params;

  try {
    const [projRows, stageRows, hoursRows, voRows] = await Promise.all([
      sql`SELECT * FROM aec_projects WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id} LIMIT 1;`,
      sql`SELECT * FROM aec_project_stages WHERE LOWER(tenant_slug) = ${tenantSlug} AND project_id = ${id} ORDER BY sort_order ASC;`,
      sql`SELECT stage_id, COALESCE(SUM(hours), 0)::numeric AS logged_hours FROM aec_timesheets WHERE LOWER(tenant_slug) = ${tenantSlug} AND project_id = ${id} GROUP BY stage_id;`,
      sql`SELECT * FROM aec_variations WHERE LOWER(tenant_slug) = ${tenantSlug} AND project_id = ${id} ORDER BY created_at DESC;`,
    ]);

    if (!projRows || projRows.length === 0) {
      return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });
    }

    const hoursByStage = new Map<string, number>();
    for (const h of hoursRows || []) {
      hoursByStage.set(String(h.stage_id || ""), Number(h.logged_hours || 0));
    }

    const p = projRows[0];
    return NextResponse.json({
      success: true,
      project: {
        id: p.id,
        tenantSlug: p.tenant_slug,
        code: p.code,
        title: p.title,
        clientId: p.client_id || "",
        clientName: p.client_name || "",
        discipline: p.discipline,
        contractType: p.contract_type,
        contractValue: Number(p.contract_value || 0),
        constructionBudget: Number(p.construction_budget || 0),
        feePct: Number(p.fee_pct || 0),
        retentionPct: Number(p.retention_pct || 5),
        currentStage: p.current_stage,
        status: p.status,
        siteLocation: p.site_location || "",
        crmDealId: p.crm_deal_id || "",
        accountingCompanyId: p.accounting_company_id || "",
        projectLeadId: p.project_lead_id || "",
        startDate: p.start_date,
        targetEndDate: p.target_end_date,
        createdAt: p.created_at,
      },
      stages: (stageRows || []).map((s: any) => ({
        id: s.id,
        projectId: s.project_id,
        templateCode: s.template_code,
        sortOrder: Number(s.sort_order || 0),
        name: s.name,
        weightPct: Number(s.weight_pct || 0),
        feeAmount: Number(s.fee_amount || 0),
        budgetedHours: Number(s.budgeted_hours || 0),
        loggedHours: hoursByStage.get(String(s.id)) || 0,
        dueDate: s.due_date,
        signoffStatus: s.signoff_status,
        signedBy: s.signed_by || "",
        signedAt: s.signed_at,
        notes: s.notes || "",
      })),
      variations: voRows || [],
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Failed to fetch project" }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_projects");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const { id } = await context.params;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  if (!canPerformAecRole(actor, ["admin", "md", "general_manager", "manager"])) {
    return NextResponse.json({ success: false, error: "Insufficient permissions" }, { status: 403 });
  }

  try {
    const [updated] = await sql`
      UPDATE aec_projects
      SET title = COALESCE(${body.title ?? null}, title),
          client_name = COALESCE(${body.clientName ?? null}, client_name),
          discipline = COALESCE(${body.discipline ?? null}, discipline),
          current_stage = COALESCE(${body.currentStage ?? null}, current_stage),
          status = COALESCE(${body.status ?? null}, status),
          site_location = COALESCE(${body.siteLocation ?? null}, site_location),
          contract_value = COALESCE(${body.contractValue !== undefined ? Number(body.contractValue) : null}, contract_value),
          updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
      RETURNING *;
    `;
    if (!updated) {
      return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, project: updated });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Failed to update project" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await resolveAecTenant(request, undefined, "aec_projects");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const { id } = await context.params;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  if (!canPerformAecRole(actor, ["admin", "md"])) {
    return NextResponse.json({ success: false, error: "Only Admin or MD can archive/delete projects" }, { status: 403 });
  }

  try {
    await sql`
      UPDATE aec_projects SET status = 'archived', updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
    `;
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Failed to archive project" }, { status: 500 });
  }
}
