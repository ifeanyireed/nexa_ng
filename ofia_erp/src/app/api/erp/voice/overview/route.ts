import { NextResponse } from "next/server";
import {
  resolveVoiceTenant,
  resolveVoiceActor,
  canAccessVoiceSubModule,
  checkVoiceMinuteQuota,
} from "@/lib/voice-db";
import { getTenantSubscriptionState } from "@/lib/subscription-enforcer";
import { VOICE_PACKAGES } from "@/lib/pricing-plans";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const tenantRes = await resolveVoiceTenant(request);
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveVoiceActor(request, sql, tenantSlug);
  if (!canAccessVoiceSubModule(actor)) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const subState = await getTenantSubscriptionState(tenantSlug);
  const voiceQuotas = subState.plan.quotas.voiceQuotas || {
    maxVoiceAgents: 2,
    includedMinutesMonthly: 400,
    outboundEnabled: true,
  };

  const usage = await checkVoiceMinuteQuota(sql, tenantSlug);

  const [agentStats] = await sql`
    SELECT
      COUNT(*)::int AS total_agents,
      COUNT(*) FILTER (WHERE status = 'active')::int AS active_agents
    FROM voice_agents
    WHERE LOWER(tenant_slug) = ${tenantSlug};
  `;

  const [numStats] = await sql`
    SELECT COUNT(*)::int AS total_numbers
    FROM voice_phone_numbers
    WHERE LOWER(tenant_slug) = ${tenantSlug};
  `;

  const [dncStats] = await sql`
    SELECT COUNT(*)::int AS dnc_count
    FROM voice_dnc_optouts
    WHERE LOWER(tenant_slug) = ${tenantSlug};
  `;

  const [callStats] = await sql`
    SELECT
      COUNT(*)::int AS total_calls,
      COUNT(*) FILTER (WHERE direction = 'inbound')::int AS inbound_calls,
      COUNT(*) FILTER (WHERE direction = 'outbound')::int AS outbound_calls,
      COUNT(*) FILTER (WHERE task_completed = TRUE)::int AS completed_tasks
    FROM voice_call_sessions
    WHERE LOWER(tenant_slug) = ${tenantSlug};
  `;

  return NextResponse.json({
    success: true,
    tenantSlug,
    planTier: subState.planTier,
    planName: subState.plan.name,
    voiceSubModules: subState.voiceSubModules,
    quotas: voiceQuotas,
    usage,
    metrics: {
      totalAgents: Number(agentStats?.total_agents || 0),
      activeAgents: Number(agentStats?.active_agents || 0),
      totalNumbers: Number(numStats?.total_numbers || 0),
      dncCount: Number(dncStats?.dnc_count || 0),
      totalCalls: Number(callStats?.total_calls || 0),
      inboundCalls: Number(callStats?.inbound_calls || 0),
      outboundCalls: Number(callStats?.outbound_calls || 0),
      completedTasks: Number(callStats?.completed_tasks || 0),
    },
    packages: VOICE_PACKAGES,
  });
}
