import { NextResponse } from "next/server";
import {
  fetchAccountingRevenueSummary,
  isExecutive,
  isMDOrAdmin,
  recordStrategyAudit,
  resolveStrategyActor,
  resolveStrategyTenant,
} from "@/lib/strategy-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveStrategyTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const [missions, businessLines, objectives, monthlyTargets] = await Promise.all([
      sql`SELECT * FROM strategy_annual_missions WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY fiscal_year DESC, created_at DESC;`,
      sql`SELECT * FROM strategy_business_lines WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY annual_target DESC, name ASC;`,
      sql`SELECT * FROM strategy_objectives WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY quarter ASC NULLS FIRST, created_at DESC;`,
      sql`SELECT * FROM strategy_monthly_targets WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY fiscal_year DESC, month ASC;`,
    ]);
    const accounting = await fetchAccountingRevenueSummary(sql, tenantSlug, businessLines);

    return NextResponse.json({
      success: true,
      missions,
      businessLines,
      objectives,
      monthlyTargets,
      accounting,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load strategic roadmap" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveStrategyTenant(request, body);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const actor = await resolveStrategyActor(request, sql, tenantSlug, body);

  if (!isExecutive(actor)) {
    return NextResponse.json(
      { success: false, error: "Only General Manager, MD, or Admin can create strategic roadmap records." },
      { status: 403 }
    );
  }

  try {
    const kind = String(body.kind || "mission");
    const id = `${kind.slice(0, 4)}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    if (kind === "mission") {
      const status = isMDOrAdmin(actor) && body.status === "active" ? "active" : "draft";
      await sql`
        INSERT INTO strategy_annual_missions (
          id, tenant_slug, fiscal_year, title, description, currency, financial_target,
          executive_sponsor_id, executive_sponsor_name, coordinated_by_gm_id, status
        ) VALUES (
          ${id}, ${tenantSlug}, ${Number(body.fiscalYear || new Date().getFullYear())},
          ${String(body.title || "").trim()}, ${String(body.description || "")},
          ${String(body.currency || "NGN")}, ${Number(body.financialTarget || 0)},
          ${String(body.executiveSponsorId || "")}, ${String(body.executiveSponsorName || "")},
          ${actor.id}, ${status}
        );
      `;
    } else if (kind === "business_line") {
      await sql`
        INSERT INTO strategy_business_lines (
          id, tenant_slug, mission_id, code, name, annual_target, owner_id, owner_name, accounting_dimension_tag
        ) VALUES (
          ${id}, ${tenantSlug}, ${String(body.missionId || "")}, ${String(body.code || "").trim()},
          ${String(body.name || "").trim()}, ${Number(body.annualTarget || 0)},
          ${String(body.ownerId || "")}, ${String(body.ownerName || "")},
          ${String(body.accountingDimensionTag || "")}
        );
      `;
    } else if (kind === "objective") {
      await sql`
        INSERT INTO strategy_objectives (
          id, tenant_slug, mission_id, business_line_id, department_code, quarter, objective_type,
          title, success_indicators, target_value, unit, weight, start_date, end_date, sponsor_id
        ) VALUES (
          ${id}, ${tenantSlug}, ${String(body.missionId || "")}, ${String(body.businessLineId || "")},
          ${String(body.departmentCode || "")},
          ${body.quarter ? Number(body.quarter) : null}, ${String(body.objectiveType || "financial")},
          ${String(body.title || "").trim()}, ${JSON.stringify(body.successIndicators || [])}::jsonb,
          ${Number(body.targetValue || 0)}, ${String(body.unit || "")},
          ${Number(body.weight || 0)}, ${body.startDate || null}, ${body.endDate || null}, ${String(body.sponsorId || actor.id)}
        );
      `;
    } else if (kind === "monthly_target") {
      await sql`
        INSERT INTO strategy_monthly_targets (
          id, tenant_slug, mission_id, business_line_id, objective_id,
          fiscal_year, quarter, month, revenue_target, operational_target_label, operational_target_value
        ) VALUES (
          ${id}, ${tenantSlug}, ${String(body.missionId || "")}, ${String(body.businessLineId || "")},
          ${String(body.objectiveId || "")}, ${Number(body.fiscalYear || new Date().getFullYear())},
          ${Number(body.quarter || 1)}, ${Number(body.month || 1)},
          ${Number(body.revenueTarget || 0)}, ${String(body.operationalTargetLabel || "")},
          ${Number(body.operationalTargetValue || 0)}
        );
      `;
    } else {
      return NextResponse.json({ success: false, error: "Unsupported roadmap record kind" }, { status: 400 });
    }

    await recordStrategyAudit(sql, tenantSlug, {
      actorId: actor.id,
      actorRole: actor.role,
      entityType: kind,
      entityId: id,
      action: "create",
      afterState: body,
    });

    return NextResponse.json({ success: true, id }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to create roadmap record" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveStrategyTenant(request, body);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const actor = await resolveStrategyActor(request, sql, tenantSlug, body);

  if (!isExecutive(actor)) {
    return NextResponse.json(
      { success: false, error: "Unauthorized to modify strategic roadmap." },
      { status: 403 }
    );
  }

  try {
    const action = String(body.action || "");
    const missionId = String(body.missionId || body.id || "");

    if (action === "submit_for_md_approval") {
      await sql`
        UPDATE strategy_annual_missions
        SET status = 'pending_md_approval', coordinated_by_gm_id = ${actor.id}, updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${missionId};
      `;
    } else if (action === "md_approve") {
      if (!isMDOrAdmin(actor)) {
        return NextResponse.json(
          { success: false, error: "Only the Managing Director or Admin can approve annual financial missions." },
          { status: 403 }
        );
      }
      await sql`
        UPDATE strategy_annual_missions
        SET status = 'active', approved_by_md_id = ${actor.id}, approved_at = NOW(), updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${missionId};
      `;
    } else if (action === "update_financial_target") {
      const existing = await sql`
        SELECT status, financial_target FROM strategy_annual_missions
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${missionId} LIMIT 1;
      `;
      if (existing.length > 0 && existing[0].status === "active" && !isMDOrAdmin(actor)) {
        return NextResponse.json(
          {
            success: false,
            error: "Active MD-approved annual financial targets cannot be modified by the GM without MD approval.",
          },
          { status: 403 }
        );
      }
      await sql`
        UPDATE strategy_annual_missions
        SET financial_target = ${Number(body.financialTarget || 0)}, updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${missionId};
      `;
    } else {
      return NextResponse.json({ success: false, error: "Unknown action" }, { status: 400 });
    }

    await recordStrategyAudit(sql, tenantSlug, {
      actorId: actor.id,
      actorRole: actor.role,
      entityType: "annual_mission",
      entityId: missionId,
      action,
      afterState: body,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update strategic roadmap" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const ctx = await resolveStrategyTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const actor = await resolveStrategyActor(request, sql, tenantSlug);

  if (!isExecutive(actor)) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const url = new URL(request.url);
    const kind = url.searchParams.get("kind") || "";
    const id = url.searchParams.get("id") || "";
    if (!id) return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });

    if (kind === "business_line") {
      await sql`DELETE FROM strategy_business_lines WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;
    } else if (kind === "objective") {
      await sql`DELETE FROM strategy_objectives WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;
    } else if (kind === "monthly_target") {
      await sql`DELETE FROM strategy_monthly_targets WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;
    } else {
      return NextResponse.json({ success: false, error: "Unsupported delete kind" }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Delete failed" }, { status: 500 });
  }
}
