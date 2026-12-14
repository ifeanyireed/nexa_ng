import { NextResponse } from "next/server";
import {
  recordStrategyAudit,
  resolveStrategyActor,
  resolveStrategyTenant,
} from "@/lib/strategy-db";

export const dynamic = "force-dynamic";

async function runStrategyAutomations(request: Request) {
  const ctx = await resolveStrategyTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const actor = await resolveStrategyActor(request, sql, tenantSlug);

  try {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const in48hStr = new Date(now.getTime() + 48 * 3600_000).toISOString().slice(0, 10);

    // 1. Flag open deliverables past due_date as 'overdue'
    const flagged = await sql`
      UPDATE strategy_deliverables
      SET status = 'overdue', updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND status IN ('not_started', 'scheduled', 'in_progress', 'changes_requested')
        AND due_date < ${todayStr}
      RETURNING id, title, accountable_owner_id, accountable_owner_name, department_code, due_date;
    `;

    // 2. Evaluate active notification rules
    const [rules, approaching] = await Promise.all([
      sql`SELECT * FROM strategy_notification_rules WHERE LOWER(tenant_slug) = ${tenantSlug} AND is_active = TRUE;`,
      sql`
        SELECT id, title, accountable_owner_id, accountable_owner_name, due_date
        FROM strategy_deliverables
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND status IN ('not_started', 'in_progress', 'changes_requested')
          AND due_date BETWEEN ${todayStr} AND ${in48hStr};
      `,
    ]);

    let dispatchesCreated = 0;
    const createDispatch = async (params: {
      ruleId?: string;
      eventKey: string;
      entityType: string;
      entityId: string;
      recipientId: string;
      recipientRole: string;
      title: string;
      message: string;
    }) => {
      const id = `snd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      await sql`
        INSERT INTO strategy_notification_dispatches (
          id, tenant_slug, rule_id, event_key, entity_type, entity_id,
          recipient_id, recipient_role, title, message, channel, status
        ) VALUES (
          ${id}, ${tenantSlug}, ${params.ruleId || ""}, ${params.eventKey}, ${params.entityType},
          ${params.entityId}, ${params.recipientId}, ${params.recipientRole},
          ${params.title}, ${params.message}, 'in_app', 'sent'
        );
      `;
      dispatchesCreated += 1;
    };

    for (const d of flagged) {
      const rule = rules.find((r: any) => r.event_key === "deliverable_overdue");
      await createDispatch({
        ruleId: rule?.id,
        eventKey: "deliverable_overdue",
        entityType: "deliverable",
        entityId: d.id,
        recipientId: d.accountable_owner_id,
        recipientRole: "manager",
        title: `Overdue Deliverable: ${d.title}`,
        message: `${d.accountable_owner_name || d.accountable_owner_id} (${d.department_code}) passed due date ${String(d.due_date).slice(0, 10)}.`,
      });
    }

    for (const d of approaching) {
      const rule = rules.find((r: any) => r.event_key === "deadline_approaching");
      await createDispatch({
        ruleId: rule?.id,
        eventKey: "deadline_approaching",
        entityType: "deliverable",
        entityId: d.id,
        recipientId: d.accountable_owner_id,
        recipientRole: "employee",
        title: `Deadline Approaching: ${d.title}`,
        message: `Due on ${String(d.due_date).slice(0, 10)}. Submit evidence for review on time.`,
      });
    }

    await recordStrategyAudit(sql, tenantSlug, {
      actorId: actor.id,
      actorRole: actor.role,
      entityType: "automation_cron",
      entityId: todayStr,
      action: "run",
      afterState: { flaggedOverdue: flagged.length, approachingCount: approaching.length, dispatchesCreated },
    });

    return NextResponse.json({
      success: true,
      flaggedOverdue: flagged.length,
      approachingCount: approaching.length,
      dispatchesCreated,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to execute strategy automations" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  return runStrategyAutomations(request);
}

export async function GET(request: Request) {
  return runStrategyAutomations(request);
}
