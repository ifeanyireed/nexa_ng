import { NextResponse } from "next/server";
import {
  canPerformAecRole,
  computeMilestoneAmounts,
  newAecId,
  nextAecSequence,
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
    SELECT v.*, p.code AS project_code, p.title AS project_title
    FROM aec_variations v
    LEFT JOIN aec_projects p ON p.id = v.project_id AND LOWER(p.tenant_slug) = LOWER(v.tenant_slug)
    WHERE LOWER(v.tenant_slug) = ${tenantSlug}
      AND (${projectId === ""} OR v.project_id = ${projectId})
    ORDER BY v.created_at DESC;
  `;

  return NextResponse.json({ success: true, variations: rows || [] });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_fees");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  const projectId = String(body.projectId || "").trim();
  const title = String(body.title || "").trim();
  if (!projectId || !title) {
    return NextResponse.json({ success: false, error: "projectId and title are required" }, { status: 400 });
  }

  const voNumber = String(
    body.voNumber || (await nextAecSequence(sql, tenantSlug, projectId, "vo", "VO"))
  );

  const [created] = await sql`
    INSERT INTO aec_variations (
      id, tenant_slug, tenant_id, project_id, vo_number, title, description,
      fee_delta, days_delta, status, requested_by
    ) VALUES (
      ${newAecId("aec_vo")}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${voNumber},
      ${title}, ${String(body.description || "")},
      ${Number(body.feeDelta || 0)}, ${Number(body.daysDelta || 0)},
      ${String(body.status || "client_review")}, ${actor.name}
    )
    RETURNING *;
  `;

  return NextResponse.json({ success: true, variation: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_fees");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  const id = String(body.id || "").trim();
  const status = String(body.status || "").trim();
  if (!id || !status) return NextResponse.json({ success: false, error: "id and status are required" }, { status: 400 });

  if (status === "approved" && !canPerformAecRole(actor, ["admin", "md", "general_manager", "manager", "client"])) {
    return NextResponse.json({ success: false, error: "Insufficient permissions to approve variation" }, { status: 403 });
  }

  const existing = await sql`
    SELECT * FROM aec_variations WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id} LIMIT 1;
  `;
  if (!existing || existing.length === 0) {
    return NextResponse.json({ success: false, error: "Variation order not found" }, { status: 404 });
  }
  const prev = existing[0];

  const [updated] = await sql`
    UPDATE aec_variations
    SET status = ${status},
        approved_by = CASE WHEN ${status === "approved"} THEN ${actor.name} ELSE approved_by END,
        approved_at = CASE WHEN ${status === "approved"} THEN NOW() ELSE approved_at END,
        updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
    RETURNING *;
  `;

  // Only adjust contract value and create milestone on first transition to approved
  if (status === "approved" && prev.status !== "approved") {
    const delta = Number(prev.fee_delta || 0);
    await sql`
      UPDATE aec_projects
      SET contract_value = contract_value + ${delta},
          updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${prev.project_id};
    `;

    if (delta > 0) {
      const calc = computeMilestoneAmounts({ amount: delta });
      await sql`
        INSERT INTO aec_fee_milestones (
          id, tenant_slug, tenant_id, project_id, label, calculation_basis,
          amount, vat_rate, vat_amount, wht_rate, wht_amount, retention_amount, net_receivable, status
        ) VALUES (
          ${newAecId("aec_fee")}, ${tenantSlug}, ${tenantSlug}, ${prev.project_id},
          ${`Variation ${prev.vo_number}: ${prev.title}`}, 'variation',
          ${calc.amount}, ${calc.vatRate}, ${calc.vatAmount}, ${calc.whtRate}, ${calc.whtAmount},
          ${calc.retentionAmount}, ${calc.netReceivable}, 'ready_to_bill'
        );
      `;
    }
  }

  return NextResponse.json({ success: true, variation: updated });
}
