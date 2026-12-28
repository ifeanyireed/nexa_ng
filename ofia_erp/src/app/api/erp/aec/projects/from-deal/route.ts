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

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_projects");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  if (!canPerformAecRole(actor, ["admin", "md", "general_manager", "manager", "marketer", "sales_closer"])) {
    return NextResponse.json({ success: false, error: "Insufficient permissions to convert CRM deal" }, { status: 403 });
  }

  const crmDealId = String(body.crmDealId || body.dealId || "").trim();
  const title = String(body.title || body.dealTitle || "").trim();
  if (!title) {
    return NextResponse.json({ success: false, error: "Deal title or project title is required" }, { status: 400 });
  }

  const contractValue = Math.max(0, Number(body.contractValue || body.dealValue || 0));
  const code = String(body.code || `CRM-${Date.now().toString().slice(-5)}`).trim().toUpperCase();
  const templateKey = String(body.stageTemplate || "RIBA").toUpperCase() === "ENGINEERING" ? "ENGINEERING" : "RIBA";
  const stages = AEC_STAGE_TEMPLATES[templateKey];
  const projectId = newAecId("aec_prj");

  try {
    const [created] = await sql`
      INSERT INTO aec_projects (
        id, tenant_slug, tenant_id, code, title, client_id, client_name,
        discipline, contract_type, contract_value, current_stage, status,
        site_location, crm_deal_id, project_lead_id
      ) VALUES (
        ${projectId}, ${tenantSlug}, ${tenantSlug}, ${code}, ${title},
        ${String(body.clientId || "")}, ${String(body.clientName || body.companyName || "Client")},
        ${String(body.discipline || "architecture")}, ${String(body.contractType || "lump_sum")},
        ${contractValue}, ${stages[0]?.templateCode || "RIBA_0"}, 'active',
        ${String(body.siteLocation || "")}, ${crmDealId}, ${actor.id}
      )
      RETURNING *;
    `;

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
      if (stageFee > 0) {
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

    return NextResponse.json({ success: true, project: created }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Failed to convert CRM deal" }, { status: 500 });
  }
}
