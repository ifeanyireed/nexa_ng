import { NextResponse } from "next/server";
import {
  AEC_STAGE_TEMPLATES,
  canPerformAecRole,
  computeMilestoneAmounts,
  newAecId,
  resolveAecActor,
  resolveAecTenant,
} from "@/lib/aec-db";

export const dynamic = "force-dynamic";

function mapProject(p: any) {
  return {
    id: p.id,
    tenantSlug: p.tenant_slug,
    code: p.code,
    title: p.title,
    clientId: p.client_id || "",
    clientName: p.client_name || "",
    discipline: p.discipline || "architecture",
    contractType: p.contract_type || "percentage",
    contractValue: Number(p.contract_value || 0),
    constructionBudget: Number(p.construction_budget || 0),
    feePct: Number(p.fee_pct || 0),
    retentionPct: Number(p.retention_pct || 5),
    currentStage: p.current_stage || "RIBA_0",
    status: p.status || "active",
    siteLocation: p.site_location || "",
    crmDealId: p.crm_deal_id || "",
    accountingCompanyId: p.accounting_company_id || "",
    projectLeadId: p.project_lead_id || "",
    startDate: p.start_date,
    targetEndDate: p.target_end_date,
    createdAt: p.created_at,
  };
}

export async function GET(request: Request) {
  const ctx = await resolveAecTenant(request, undefined, "aec_projects");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const url = new URL(request.url);
  const status = (url.searchParams.get("status") || "").trim();
  const discipline = (url.searchParams.get("discipline") || "").trim();
  const clientId = (url.searchParams.get("clientId") || "").trim();

  try {
    const rows = await sql`
      SELECT *
      FROM aec_projects
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND (${status === ""} OR status = ${status})
        AND (${discipline === ""} OR discipline = ${discipline})
        AND (${clientId === ""} OR client_id = ${clientId})
      ORDER BY created_at DESC;
    `;
    return NextResponse.json({
      success: true,
      projects: (rows || []).map(mapProject),
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Failed to list projects" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_projects");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  if (!canPerformAecRole(actor, ["admin", "md", "general_manager", "manager", "marketer"])) {
    return NextResponse.json({ success: false, error: "Insufficient permissions to create projects" }, { status: 403 });
  }

  const title = String(body.title || "").trim();
  if (!title) {
    return NextResponse.json({ success: false, error: "Project title is required" }, { status: 400 });
  }

  const code = String(body.code || `PRJ-${Date.now().toString().slice(-5)}`).trim().toUpperCase();
  const contractType = String(body.contractType || "percentage").trim();
  const constructionBudget = Math.max(0, Number(body.constructionBudget || 0));
  const feePct = Math.max(0, Number(body.feePct || 0));
  const explicitContractValue = Math.max(0, Number(body.contractValue || 0));
  const contractValue =
    explicitContractValue > 0
      ? explicitContractValue
      : contractType === "percentage" && constructionBudget > 0 && feePct > 0
      ? Number(((constructionBudget * feePct) / 100).toFixed(2))
      : 0;

  const templateKey = String(body.stageTemplate || "RIBA").toUpperCase() === "ENGINEERING" ? "ENGINEERING" : "RIBA";
  const stages = AEC_STAGE_TEMPLATES[templateKey];
  const initialStage = stages[0]?.templateCode || "RIBA_0";
  const projectId = newAecId("aec_prj");

  try {
    const [created] = await sql`
      INSERT INTO aec_projects (
        id, tenant_slug, tenant_id, code, title, client_id, client_name,
        discipline, contract_type, contract_value, construction_budget, fee_pct, retention_pct,
        current_stage, status, site_location, crm_deal_id, accounting_company_id, project_lead_id,
        start_date, target_end_date
      ) VALUES (
        ${projectId}, ${tenantSlug}, ${tenantSlug}, ${code}, ${title},
        ${String(body.clientId || "")}, ${String(body.clientName || "")},
        ${String(body.discipline || "architecture")}, ${contractType},
        ${contractValue}, ${constructionBudget}, ${feePct}, ${Number(body.retentionPct ?? 5)},
        ${initialStage}, ${String(body.status || "active")}, ${String(body.siteLocation || "")},
        ${String(body.crmDealId || "")}, ${String(body.accountingCompanyId || "default")},
        ${String(body.projectLeadId || actor.id)},
        ${body.startDate || null}, ${body.targetEndDate || null}
      )
      RETURNING *;
    `;

    if (body.autoSeedStages !== false) {
      for (const st of stages) {
        const stageId = newAecId("aec_stg");
        const stageFee = Number(((contractValue * st.weightPct) / 100).toFixed(2));
        await sql`
          INSERT INTO aec_project_stages (
            id, tenant_slug, tenant_id, project_id, template_code, sort_order, name, weight_pct, fee_amount
          ) VALUES (
            ${stageId}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${st.templateCode},
            ${st.sortOrder}, ${st.name}, ${st.weightPct}, ${stageFee}
          );
        `;

        if (body.autoSeedMilestones && stageFee > 0) {
          const calc = computeMilestoneAmounts({ amount: stageFee });
          await sql`
            INSERT INTO aec_fee_milestones (
              id, tenant_slug, tenant_id, project_id, stage_id, label, calculation_basis,
              amount, vat_rate, vat_amount, wht_rate, wht_amount, retention_amount, net_receivable, status
            ) VALUES (
              ${newAecId("aec_fee")}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${stageId},
              ${`${st.name} Fee`}, 'stage_pct', ${calc.amount}, ${calc.vatRate}, ${calc.vatAmount},
              ${calc.whtRate}, ${calc.whtAmount}, ${calc.retentionAmount}, ${calc.netReceivable}, 'planned'
            );
          `;
        }
      }
    }

    return NextResponse.json({ success: true, project: mapProject(created) }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Failed to create project" }, { status: 500 });
  }
}
