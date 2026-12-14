import { NextResponse } from "next/server";
import {
  isExecutive,
  recordStrategyAudit,
  resolveStrategyActor,
  resolveStrategyTenant,
} from "@/lib/strategy-db";

export const dynamic = "force-dynamic";

function isAuthorizedFieldSupervisor(actor: any): boolean {
  if (isExecutive(actor)) return true;
  const r = (actor.role || "").toLowerCase();
  if (r === "marketer") return true;
  if (r === "manager" && (actor.department || "").toLowerCase().includes("growth")) return true;
  return Array.isArray(actor.assignedPages) && actor.assignedPages.includes("field_agents");
}

export async function GET(request: Request) {
  const ctx = await resolveStrategyTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const actor = await resolveStrategyActor(request, sql, tenantSlug);

  if (!isAuthorizedFieldSupervisor(actor)) {
    return NextResponse.json(
      { success: false, error: "Forbidden: Field Operations is restricted to GM, MD, and authorized supervisors." },
      { status: 403 }
    );
  }

  try {
    const [agents, territories, visits, activations, rules, claims] = await Promise.all([
      sql`SELECT * FROM strategy_field_agents WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`,
      sql`SELECT * FROM strategy_territories WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY name ASC;`,
      sql`SELECT * FROM strategy_field_visits WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY visit_date DESC;`,
      sql`SELECT * FROM strategy_field_activations WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`,
      sql`SELECT * FROM strategy_commission_rules WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`,
      sql`SELECT * FROM strategy_commission_claims WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`,
    ]);

    return NextResponse.json({
      success: true,
      agents,
      territories,
      visits,
      activations,
      rules,
      claims,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load field operations" },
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

  if (!isAuthorizedFieldSupervisor(actor)) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const kind = String(body.kind || "agent");
    const id = `${kind.slice(0, 4)}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    if (kind === "agent") {
      await sql`
        INSERT INTO strategy_field_agents (
          id, tenant_slug, agent_code, full_name, email, phone, agent_type, territory_id, supervisor_id, onboarding_status
        ) VALUES (
          ${id}, ${tenantSlug}, ${String(body.agentCode || id).trim()}, ${String(body.fullName || "").trim()},
          ${String(body.email || "")}, ${String(body.phone || "")}, ${String(body.agentType || "nysc_school")},
          ${String(body.territoryId || "")}, ${String(body.supervisorId || actor.id)}, ${String(body.onboardingStatus || "active")}
        );
      `;
    } else if (kind === "territory") {
      await sql`
        INSERT INTO strategy_territories (id, tenant_slug, code, name, region_state, lga, target_vertical, assigned_supervisor_id)
        VALUES (
          ${id}, ${tenantSlug}, ${String(body.code || id)}, ${String(body.name || "").trim()},
          ${String(body.regionState || "")}, ${String(body.lga || "")},
          ${String(body.targetVertical || "both")}, ${String(body.assignedSupervisorId || actor.id)}
        );
      `;
    } else if (kind === "visit") {
      await sql`
        INSERT INTO strategy_field_visits (
          id, tenant_slug, agent_id, territory_id, prospect_name, prospect_type, location, visit_date,
          contact_person, contact_phone, crm_lead_id, outcome, evidence_url
        ) VALUES (
          ${id}, ${tenantSlug}, ${String(body.agentId)}, ${String(body.territoryId || "")},
          ${String(body.prospectName || "").trim()}, ${String(body.prospectType || "school")},
          ${String(body.location || "")}, ${String(body.visitDate || new Date().toISOString().slice(0, 10))},
          ${String(body.contactPerson || "")}, ${String(body.contactPhone || "")},
          ${String(body.crmLeadId || "")}, ${String(body.outcome || "")}, ${String(body.evidenceUrl || "")}
        );
      `;
    } else if (kind === "activation") {
      // Single-agent attribution lock enforced by UNIQUE(tenant_slug, attributed_account_id, product_line)
      await sql`
        INSERT INTO strategy_field_activations (
          id, tenant_slug, agent_id, visit_id, attributed_account_id, attributed_account_name,
          product_line, subscription_amount, activation_verified, payment_verified, accounting_receipt_ref
        ) VALUES (
          ${id}, ${tenantSlug}, ${String(body.agentId)}, ${String(body.visitId || "")},
          ${String(body.attributedAccountId).trim()}, ${String(body.attributedAccountName || "")},
          ${String(body.productLine || "ofia")}, ${Number(body.subscriptionAmount || 0)},
          ${Boolean(body.activationVerified)}, ${Boolean(body.paymentVerified)}, ${String(body.accountingReceiptRef || "")}
        );
      `;
    } else if (kind === "rule") {
      await sql`
        INSERT INTO strategy_commission_rules (
          id, tenant_slug, name, agent_type, product_line, trigger_event, calc_mode, rate_value,
          requires_verified_activation, requires_verified_payment
        ) VALUES (
          ${id}, ${tenantSlug}, ${String(body.name || "").trim()}, ${String(body.agentType || "nysc_school")},
          ${String(body.productLine || "results_pro")}, ${String(body.triggerEvent || "qualified_activation")},
          ${String(body.calcMode || "flat")}, ${Number(body.rateValue || 0)},
          ${body.requiresVerifiedActivation !== false}, ${body.requiresVerifiedPayment !== false}
        );
      `;
    } else if (kind === "claim") {
      const actRows = await sql`
        SELECT * FROM strategy_field_activations WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${String(body.activationId)} LIMIT 1;
      `;
      if (actRows.length === 0) {
        return NextResponse.json({ success: false, error: "Activation record not found." }, { status: 404 });
      }
      const act = actRows[0];
      if (!act.activation_verified || !act.payment_verified) {
        return NextResponse.json(
          { success: false, error: "Commission claims require both verified activation and verified payment." },
          { status: 400 }
        );
      }
      await sql`
        INSERT INTO strategy_commission_claims (
          id, tenant_slug, agent_id, activation_id, rule_id, claim_amount, status
        ) VALUES (
          ${id}, ${tenantSlug}, ${act.agent_id}, ${act.id}, ${String(body.ruleId || "")},
          ${Number(body.claimAmount || 0)}, 'submitted'
        );
      `;
    } else {
      return NextResponse.json({ success: false, error: "Unsupported kind" }, { status: 400 });
    }

    await recordStrategyAudit(sql, tenantSlug, {
      actorId: actor.id,
      actorRole: actor.role,
      entityType: `field_${kind}`,
      entityId: id,
      action: "create",
      afterState: body,
    });

    return NextResponse.json({ success: true, id }, { status: 201 });
  } catch (err: any) {
    if (String(err?.message || "").toLowerCase().includes("unique")) {
      return NextResponse.json(
        { success: false, error: "Duplicate attribution: another agent has already claimed this customer for this product line." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save field operations record" },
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

  if (!isAuthorizedFieldSupervisor(actor)) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const kind = String(body.kind || "claim");
    const id = String(body.id || "");

    if (kind === "activation") {
      await sql`
        UPDATE strategy_field_activations
        SET activation_verified = ${body.activationVerified !== undefined ? Boolean(body.activationVerified) : true},
            payment_verified = ${body.paymentVerified !== undefined ? Boolean(body.paymentVerified) : true},
            accounting_receipt_ref = COALESCE(NULLIF(${String(body.accountingReceiptRef || "")}, ''), accounting_receipt_ref),
            updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;

      await recordStrategyAudit(sql, tenantSlug, {
        actorId: actor.id,
        actorRole: actor.role,
        entityType: "field_activation",
        entityId: id,
        action: "verify",
        afterState: body,
      });

      return NextResponse.json({ success: true });
    }

    const status = String(body.status || "supervisor_approved");
    let accountingBillId = "";

    if (status === "gm_approved" || status === "accounting_queued") {
      const claimRows = await sql`
        SELECT c.*, a.full_name AS agent_name
        FROM strategy_commission_claims c
        LEFT JOIN strategy_field_agents a
          ON a.id = c.agent_id AND LOWER(a.tenant_slug) = ${tenantSlug}
        WHERE LOWER(c.tenant_slug) = ${tenantSlug} AND c.id = ${id}
        LIMIT 1;
      `;
      if (claimRows.length > 0) {
        const claim = claimRows[0];
        const expId = `strategy-claim-${id}`.slice(0, 180);
        const agentDisplay = claim.agent_name || claim.agent_id;
        try {
          await sql`
            INSERT INTO accounting_expenses (
              id, tenant_slug, title, category, amount, status, requested_by, approved_by, description
            ) VALUES (
              ${expId}, ${tenantSlug},
              ${`Field Agent Commission — ${agentDisplay}`},
              'Field Agent Commission',
              ${Number(claim.claim_amount || 0)},
              'Approved',
              ${actor.name},
              ${actor.name},
              ${`Field Agent commission claim ${id} (Activation ${claim.activation_id})`}
            )
            ON CONFLICT (id) DO NOTHING;
          `;
          accountingBillId = expId;
        } catch {
          // Accounting tables may not be initialized yet on fresh tenant
        }
      }
    }

    await sql`
      UPDATE strategy_commission_claims
      SET status = ${status},
          approved_by = ${actor.id},
          accounting_bill_id = COALESCE(NULLIF(${accountingBillId}, ''), accounting_bill_id),
          updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
    `;

    await recordStrategyAudit(sql, tenantSlug, {
      actorId: actor.id,
      actorRole: actor.role,
      entityType: "commission_claim",
      entityId: id,
      action: `status_${status}`,
      afterState: body,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update commission claim" },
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

    if (kind === "rule") {
      await sql`DELETE FROM strategy_commission_rules WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;
    } else if (kind === "territory") {
      await sql`DELETE FROM strategy_territories WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;
    } else {
      return NextResponse.json({ success: false, error: "Unsupported delete kind" }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Delete failed" }, { status: 500 });
  }
}
