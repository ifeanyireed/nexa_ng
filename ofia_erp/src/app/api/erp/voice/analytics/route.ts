import { NextResponse } from "next/server";
import {
  resolveVoiceTenant,
  resolveVoiceActor,
  canAccessVoiceSubModule,
  checkVoiceMinuteQuota,
} from "@/lib/voice-db";
import { getTenantSubscriptionState } from "@/lib/subscription-enforcer";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const tenantRes = await resolveVoiceTenant(request, undefined, "voice_analytics");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveVoiceActor(request, sql, tenantSlug);
  if (!canAccessVoiceSubModule(actor, "voice_analytics")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const subState = await getTenantSubscriptionState(tenantSlug);
  const usage = await checkVoiceMinuteQuota(sql, tenantSlug);

  const [callAgg] = await sql`
    SELECT
      COUNT(*)::int AS total_calls,
      COUNT(*) FILTER (WHERE direction = 'inbound')::int AS inbound_calls,
      COUNT(*) FILTER (WHERE direction = 'outbound')::int AS outbound_calls,
      COALESCE(SUM(billable_minutes), 0)::numeric AS connected_minutes,
      COUNT(*) FILTER (WHERE task_completed = TRUE)::int AS completed_tasks,
      COUNT(*) FILTER (WHERE transferred_to_human = TRUE)::int AS transfers,
      COALESCE(SUM(provider_cost_ngn + ai_cost_ngn), 0)::numeric AS total_cost_ngn
    FROM voice_call_sessions
    WHERE LOWER(tenant_slug) = ${tenantSlug};
  `;

  const byAgentRows = await sql`
    SELECT
      COALESCE(a.id, s.agent_id, 'unassigned') AS agent_id,
      COALESCE(a.name, 'Default Voice Agent') AS agent_name,
      COALESCE(a.vertical, 'retail') AS vertical,
      COALESCE(a.role_type, 'receptionist') AS role_type,
      COUNT(*)::int AS calls,
      COALESCE(SUM(s.billable_minutes), 0)::numeric AS connected_minutes,
      COUNT(*) FILTER (WHERE s.task_completed = TRUE)::int AS completed_tasks,
      COUNT(*) FILTER (WHERE s.transferred_to_human = TRUE)::int AS transfers
    FROM voice_call_sessions s
    LEFT JOIN voice_agents a
      ON a.id = s.agent_id AND LOWER(a.tenant_slug) = LOWER(s.tenant_slug)
    WHERE LOWER(s.tenant_slug) = ${tenantSlug}
    GROUP BY COALESCE(a.id, s.agent_id, 'unassigned'), COALESCE(a.name, 'Default Voice Agent'), COALESCE(a.vertical, 'retail'), COALESCE(a.role_type, 'receptionist')
    ORDER BY calls DESC;
  `;

  const outcomeRows = await sql`
    SELECT
      COALESCE(NULLIF(LOWER(outcome), ''), 'unspecified') AS outcome,
      COUNT(*)::int AS count
    FROM voice_call_sessions
    WHERE LOWER(tenant_slug) = ${tenantSlug}
    GROUP BY COALESCE(NULLIF(LOWER(outcome), ''), 'unspecified')
    ORDER BY count DESC;
  `;

  const [demoAgg] = await sql`
    SELECT
      COUNT(*)::int AS demo_count,
      COUNT(*) FILTER (WHERE COALESCE(crm_lead_id, '') <> '')::int AS demo_leads
    FROM voice_demo_sessions
    WHERE LOWER(tenant_slug) = ${tenantSlug};
  `;

  let voiceRevenueAttributedNgn = 0;
  try {
    const [revRow] = await sql`
      SELECT COALESCE(SUM(raw_amount), 0)::numeric AS rev
      FROM shop_orders
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND payment_method IN ('VOICE_ORDER', 'VOICE_DISPATCH');
    `;
    voiceRevenueAttributedNgn = Number(revRow?.rev || 0);
  } catch {}

  const totalCalls = Number(callAgg?.total_calls || 0);
  const completedTasks = Number(callAgg?.completed_tasks || 0);
  const transfers = Number(callAgg?.transfers || 0);
  const connectedMinutes = Number(callAgg?.connected_minutes || 0);
  const totalCostNgn = Math.max(Number(callAgg?.total_cost_ngn || 0), usage.estimatedCostNgn);

  return NextResponse.json({
    success: true,
    tenantSlug,
    generatedAt: new Date().toISOString(),
    planTier: subState.planTier,
    planName: subState.plan.name,
    usage,
    summary: {
      totalCalls,
      inboundCalls: Number(callAgg?.inbound_calls || 0),
      outboundCalls: Number(callAgg?.outbound_calls || 0),
      connectedMinutes,
      taskCompletionRatePct:
        totalCalls > 0 ? Number(((completedTasks / totalCalls) * 100).toFixed(1)) : 0,
      humanTransferRatePct:
        totalCalls > 0 ? Number(((transfers / totalCalls) * 100).toFixed(1)) : 0,
      totalCostNgn,
      costPerConnectedMinuteNgn:
        connectedMinutes > 0 ? Number((totalCostNgn / connectedMinutes).toFixed(2)) : 0,
      demoSessionsCount: Number(demoAgg?.demo_count || 0),
      demoLeadsConverted: Number(demoAgg?.demo_leads || 0),
      voiceRevenueAttributedNgn,
    },
    byAgent: (byAgentRows || []).map((r: any) => ({
      agentId: String(r.agent_id),
      agentName: String(r.agent_name),
      vertical: String(r.vertical),
      roleType: String(r.role_type),
      calls: Number(r.calls || 0),
      connectedMinutes: Number(r.connected_minutes || 0),
      completedTasks: Number(r.completed_tasks || 0),
      transfers: Number(r.transfers || 0),
    })),
    byOutcome: (outcomeRows || []).map((r: any) => ({
      outcome: String(r.outcome),
      count: Number(r.count || 0),
    })),
  });
}
