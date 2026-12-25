import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import {
  ensureVoiceTables,
  formatVoiceE164,
  recordVoiceCallUsage,
} from "@/lib/voice-db";
import { buildTenantKey, getRedisClient } from "@/lib/redis";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ provider: string }> }
) {
  const { provider } = await params;
  if ((provider || "").toLowerCase().trim() !== "voicebip") {
    return NextResponse.json(
      { success: false, error: "Only Voicebip telephony webhooks are supported." },
      { status: 400 }
    );
  }
  const url = new URL(request.url);

  let body: any = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const rawTenant =
    request.headers.get("x-tenant-slug") ||
    url.searchParams.get("tenant") ||
    body?.tenantSlug ||
    body?.tenant_slug ||
    "";

  if (!rawTenant || rawTenant.toLowerCase().trim() === "default") {
    return NextResponse.json(
      { success: false, error: "tenant parameter is required for multi-tenant isolation" },
      { status: 400 }
    );
  }

  const tenantSlug = rawTenant.toLowerCase().trim();
  const sql = await getTenantSql(tenantSlug);
  await ensureVoiceTables(sql, tenantSlug);

  const eventType = String(body.event || body.status || "call.completed").toLowerCase().trim();
  const toNumber = formatVoiceE164(String(body.to_number || body.toNumber || ""));
  const fromNumber = formatVoiceE164(String(body.from_number || body.fromNumber || ""));
  const externalCallId = String(body.call_id || body.callId || body.sid || "").trim();

  // Inbound call routing resolution
  if (eventType === "call.inbound" || eventType === "inbound") {
    const didRows = toNumber
      ? await sql`
          SELECT assigned_agent_id
          FROM voice_phone_numbers
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND phone_number = ${toNumber}
            AND status = 'active'
          LIMIT 1;
        `
      : [];

    const assignedAgentId = didRows?.[0]?.assigned_agent_id
      ? String(didRows[0].assigned_agent_id)
      : "";

    const agentRows = assignedAgentId
      ? await sql`
          SELECT *
          FROM voice_agents
          WHERE id = ${assignedAgentId}
            AND LOWER(tenant_slug) = ${tenantSlug}
            AND status = 'active'
          LIMIT 1;
        `
      : await sql`
          SELECT *
          FROM voice_agents
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND status = 'active'
          ORDER BY created_at ASC
          LIMIT 1;
        `;

    const agent = agentRows?.[0];
    if (!agent) {
      return NextResponse.json(
        { success: false, error: "No active Voice AI agent available for inbound routing." },
        { status: 404 }
      );
    }

    const sessionId = `vsess_${randomUUID()}`;
    await sql`
      INSERT INTO voice_call_sessions (
        id, tenant_slug, agent_id, external_call_id, direction,
        caller_phone, callee_phone, status, consent_recorded, started_at
      ) VALUES (
        ${sessionId}, ${tenantSlug}, ${String(agent.id)}, ${externalCallId || sessionId},
        'inbound', ${fromNumber}, ${toNumber}, 'in_progress', TRUE, NOW()
      );
    `;

    return NextResponse.json({
      success: true,
      provider,
      sessionId,
      agent: {
        id: String(agent.id),
        name: String(agent.name),
        roleType: String(agent.role_type),
        vertical: String(agent.vertical),
        voiceId: String(agent.voice_id),
        greetingText: String(agent.greeting_text),
        disclosureText: String(agent.disclosure_text),
        escalationPhone: String(agent.escalation_phone),
      },
    });
  }

  // Idempotency lock for completed call webhook
  if (externalCallId) {
    const redis = getRedisClient();
    if (redis) {
      const lockKey = buildTenantKey("voice", tenantSlug, "call-lock", externalCallId);
      const acquired = await redis.set(lockKey, "1", { nx: true, ex: 120 });
      if (!acquired) {
        return NextResponse.json({ success: true, deduplicated: true });
      }
    }
  }

  const connectedSeconds = Math.max(0, Number(body.duration_seconds || body.connectedSeconds || 0));
  const outcome = String(body.outcome || "completed").toLowerCase().trim();
  const providerCostNgn = Number(body.provider_cost_ngn || body.providerCostNgn || 0);
  const aiCostNgn = Number(body.ai_cost_ngn || body.aiCostNgn || 0);
  const usageResult = await recordVoiceCallUsage(
    sql,
    tenantSlug,
    connectedSeconds,
    providerCostNgn,
    aiCostNgn
  );

  if (outcome === "opt_out" && (fromNumber || toNumber)) {
    const optPhone = body.direction === "inbound" ? fromNumber : toNumber;
    if (optPhone) {
      await sql`
        INSERT INTO voice_dnc_optouts (id, tenant_slug, phone_number, reason, source)
        VALUES (${`vdnc_${randomUUID()}`}, ${tenantSlug}, ${optPhone}, 'caller_requested', 'webhook')
        ON CONFLICT (LOWER(tenant_slug), phone_number) DO NOTHING;
      `;
    }
  }

  if (externalCallId) {
    const updated = await sql`
      UPDATE voice_call_sessions
      SET
        status = 'completed',
        outcome = ${outcome},
        connected_seconds = ${connectedSeconds},
        billable_minutes = ${usageResult.billableMinutes},
        provider_cost_ngn = ${providerCostNgn},
        ai_cost_ngn = ${aiCostNgn},
        task_completed = ${Boolean(body.taskCompleted)},
        transferred_to_human = ${Boolean(body.transferredToHuman)},
        ai_summary = COALESCE(${body.aiSummary ?? null}, ai_summary),
        recording_url = COALESCE(${body.recordingUrl ?? null}, recording_url),
        ended_at = NOW(),
        updated_at = NOW()
      WHERE external_call_id = ${externalCallId}
        AND LOWER(tenant_slug) = ${tenantSlug}
      RETURNING id;
    `;

    if (!updated || updated.length === 0) {
      await sql`
        INSERT INTO voice_call_sessions (
          id, tenant_slug, agent_id, external_call_id, direction, caller_phone, callee_phone,
          status, outcome, connected_seconds, billable_minutes, provider_cost_ngn, ai_cost_ngn,
          task_completed, transferred_to_human, ai_summary, recording_url, ended_at
        ) VALUES (
          ${`vsess_${randomUUID()}`}, ${tenantSlug}, ${String(body.agentId || "")}, ${externalCallId},
          ${String(body.direction || "inbound")}, ${fromNumber}, ${toNumber},
          'completed', ${outcome}, ${connectedSeconds}, ${usageResult.billableMinutes},
          ${providerCostNgn}, ${aiCostNgn}, ${Boolean(body.taskCompleted)},
          ${Boolean(body.transferredToHuman)}, ${String(body.aiSummary || "")},
          ${String(body.recordingUrl || "")}, NOW()
        );
      `;
    }
  }

  return NextResponse.json({
    success: true,
    provider,
    billableMinutes: usageResult.billableMinutes,
  });
}
