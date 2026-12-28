import { NextResponse } from "next/server";
import { resolveAecTenant } from "@/lib/aec-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAecTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql, aecSubModules } = ctx;

  try {
    const [projStats, feeStats, tsStats, rfiStats, ipcStats, permitStats, licStats, recentProjects] =
      await Promise.all([
        sql`
          SELECT
            COUNT(*) FILTER (WHERE status = 'active')::int AS active_projects,
            COALESCE(SUM(contract_value) FILTER (WHERE status <> 'archived'), 0)::numeric AS total_contract_value
          FROM aec_projects
          WHERE LOWER(tenant_slug) = ${tenantSlug};
        `,
        sql`
          SELECT
            COALESCE(SUM(amount) FILTER (WHERE status IN ('invoiced', 'paid')), 0)::numeric AS total_invoiced,
            COALESCE(SUM(amount) FILTER (WHERE status IN ('planned', 'ready_to_bill')), 0)::numeric AS unbilled_wip
          FROM aec_fee_milestones
          WHERE LOWER(tenant_slug) = ${tenantSlug};
        `,
        sql`
          SELECT
            COALESCE(SUM(hours), 0)::numeric AS total_hours,
            COALESCE(SUM(hours) FILTER (WHERE billable = true), 0)::numeric AS billable_hours
          FROM aec_timesheets
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND work_date >= CURRENT_DATE - INTERVAL '30 days';
        `,
        sql`
          SELECT COUNT(*)::int AS open_rfis
          FROM aec_rfis
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND status IN ('open', 'under_review', 'overdue');
        `,
        sql`
          SELECT COALESCE(SUM(net_payable), 0)::numeric AS pending_ipc_amount
          FROM aec_ipcs
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND status IN ('submitted', 'qs_verified', 'certified');
        `,
        sql`
          SELECT COUNT(*)::int AS expiring_permits
          FROM aec_permits
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND expiry_date IS NOT NULL
            AND expiry_date <= CURRENT_DATE + INTERVAL '30 days'
            AND status <> 'expired';
        `,
        sql`
          SELECT COUNT(*)::int AS expiring_licenses
          FROM aec_practice_licenses
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND expiry_date IS NOT NULL
            AND expiry_date <= CURRENT_DATE + INTERVAL '30 days';
        `,
        sql`
          SELECT *
          FROM aec_projects
          WHERE LOWER(tenant_slug) = ${tenantSlug}
          ORDER BY created_at DESC
          LIMIT 8;
        `,
      ]);

    const totalHours = Number(tsStats?.[0]?.total_hours || 0);
    const billableHours = Number(tsStats?.[0]?.billable_hours || 0);
    const utilizationPct = totalHours > 0 ? Math.round((billableHours / totalHours) * 100) : 0;

    return NextResponse.json({
      success: true,
      tenantSlug,
      aecSubModules,
      metrics: {
        activeProjects: Number(projStats?.[0]?.active_projects || 0),
        totalContractValue: Number(projStats?.[0]?.total_contract_value || 0),
        totalInvoiced: Number(feeStats?.[0]?.total_invoiced || 0),
        unbilledWip: Number(feeStats?.[0]?.unbilled_wip || 0),
        utilizationPct,
        openRfis: Number(rfiStats?.[0]?.open_rfis || 0),
        expiringPermitsOrLicenses:
          Number(permitStats?.[0]?.expiring_permits || 0) + Number(licStats?.[0]?.expiring_licenses || 0),
        pendingIpcAmount: Number(ipcStats?.[0]?.pending_ipc_amount || 0),
      },
      recentProjects: (recentProjects || []).map((p: any) => ({
        id: p.id,
        tenantSlug: p.tenant_slug,
        code: p.code,
        title: p.title,
        clientId: p.client_id,
        clientName: p.client_name,
        discipline: p.discipline,
        contractType: p.contract_type,
        contractValue: Number(p.contract_value || 0),
        constructionBudget: Number(p.construction_budget || 0),
        feePct: Number(p.fee_pct || 0),
        retentionPct: Number(p.retention_pct || 5),
        currentStage: p.current_stage,
        status: p.status,
        siteLocation: p.site_location,
        crmDealId: p.crm_deal_id,
        accountingCompanyId: p.accounting_company_id,
        projectLeadId: p.project_lead_id,
        startDate: p.start_date,
        targetEndDate: p.target_end_date,
        createdAt: p.created_at,
      })),
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Failed to load AEC overview" }, { status: 500 });
  }
}
