import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";

export const dynamic = "force-dynamic";

const NEGATIVE_KEYWORDS = [
  "scam",
  "delay",
  "delayed",
  "broken",
  "refund",
  "terrible",
  "worst",
  "late",
  "missing",
  "stolen",
  "fraud",
  "damaged",
  "angry",
  "disappointed",
  "fake",
  "bad",
  "never arrived",
  "unacceptable",
];

const POSITIVE_KEYWORDS = [
  "love",
  "great",
  "fast",
  "amazing",
  "best",
  "recommend",
  "excellent",
  "awesome",
  "thank",
  "thanks",
  "smooth",
  "quick",
  "happy",
  "reliable",
  "quality",
];

function scoreMentionSentiment(text: string): {
  sentiment: "positive" | "neutral" | "negative";
  score: number;
} {
  const lower = (text || "").toLowerCase();
  let negHits = 0;
  let posHits = 0;
  for (const kw of NEGATIVE_KEYWORDS) {
    if (lower.includes(kw)) negHits += 1;
  }
  for (const kw of POSITIVE_KEYWORDS) {
    if (lower.includes(kw)) posHits += 1;
  }
  const rawScore = Number(((posHits - negHits) / Math.max(1, posHits + negHits)).toFixed(2));
  if (negHits > posHits) return { sentiment: "negative", score: Math.min(-0.25, rawScore) };
  if (posHits > negHits) return { sentiment: "positive", score: Math.max(0.25, rawScore) };
  return { sentiment: "neutral", score: 0 };
}

function parseJsonArray(val: unknown): string[] {
  if (Array.isArray(val)) return val.map((x) => String(x || "")).filter(Boolean);
  if (typeof val === "string") {
    try {
      const p = JSON.parse(val);
      if (Array.isArray(p)) return p.map((x) => String(x || "")).filter(Boolean);
    } catch {}
  }
  return [];
}

function mapMonitorRow(r: any) {
  return {
    id: String(r.id),
    tenantSlug: String(r.tenant_slug),
    name: String(r.name || ""),
    monitorType: String(r.monitor_type || "keyword"),
    queryTerms: parseJsonArray(r.query_terms),
    platforms: parseJsonArray(r.platforms),
    autoEscalateNegative: Boolean(r.auto_escalate_negative),
    escalationTargetRole: String(r.escalation_target_role || "manager"),
    isActive: Boolean(r.is_active),
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
  };
}

function mapMentionRow(r: any) {
  return {
    id: String(r.id),
    tenantSlug: String(r.tenant_slug),
    monitorId: String(r.monitor_id || ""),
    platform: String(r.platform || ""),
    externalId: String(r.external_id || ""),
    authorHandle: String(r.author_handle || ""),
    content: String(r.content || ""),
    permalink: String(r.permalink || ""),
    sentiment: String(r.sentiment || "neutral"),
    sentimentScore: Number(r.sentiment_score || 0),
    escalatedToRole: String(r.escalated_to_role || ""),
    escalationTicketId: String(r.escalation_ticket_id || ""),
    status: String(r.status || "new"),
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
  };
}

export async function GET(request: Request) {
  const tenantRes = await resolveSocialTenant(request, undefined, "social_listening");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_listening")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const sentiment = (url.searchParams.get("sentiment") || "").toLowerCase().trim();
  const status = (url.searchParams.get("status") || "").toLowerCase().trim();
  const monitorId = (url.searchParams.get("monitorId") || "").trim();

  const monitorRows = await sql`
    SELECT *
    FROM social_listening_monitors
    WHERE LOWER(tenant_slug) = ${tenantSlug}
    ORDER BY created_at DESC;
  `;

  const mentionRows = await sql`
    SELECT *
    FROM social_mentions
    WHERE LOWER(tenant_slug) = ${tenantSlug}
      AND (${sentiment} = '' OR LOWER(sentiment) = ${sentiment})
      AND (${status} = '' OR LOWER(status) = ${status})
      AND (${monitorId} = '' OR monitor_id = ${monitorId})
    ORDER BY created_at DESC
    LIMIT 150;
  `;

  const countRows = await sql`
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE LOWER(sentiment) = 'negative')::int AS negative,
      COUNT(*) FILTER (WHERE LOWER(status) = 'escalated')::int AS escalated,
      COUNT(*) FILTER (WHERE LOWER(status) IN ('new', 'reviewed'))::int AS open_count
    FROM social_mentions
    WHERE LOWER(tenant_slug) = ${tenantSlug};
  `;

  const summary = {
    total: Number(countRows?.[0]?.total || 0),
    negative: Number(countRows?.[0]?.negative || 0),
    escalated: Number(countRows?.[0]?.escalated || 0),
    open: Number(countRows?.[0]?.open_count || 0),
  };

  return NextResponse.json({
    success: true,
    monitors: (monitorRows || []).map(mapMonitorRow),
    mentions: (mentionRows || []).map(mapMentionRow),
    summary,
  });
}

export async function POST(request: Request) {
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const tenantRes = await resolveSocialTenant(request, body, "social_listening");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_listening")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  if (body.action === "capture_mention") {
    const content = String(body.content || "").trim();
    if (!content) {
      return NextResponse.json({ success: false, error: "content is required" }, { status: 400 });
    }

    const monitorId = String(body.monitorId || "manual").trim();
    const platform = String(body.platform || "x").toLowerCase().trim();
    const authorHandle = String(body.authorHandle || "@unknown").trim();
    const permalink = String(body.permalink || "").trim();
    const externalId = String(body.externalId || `mnt_${randomUUID().slice(0, 12)}`).trim();

    const scored = scoreMentionSentiment(content);
    const sentiment =
      body.sentiment && ["positive", "neutral", "negative"].includes(String(body.sentiment).toLowerCase())
        ? String(body.sentiment).toLowerCase()
        : scored.sentiment;
    const sentimentScore =
      body.sentimentScore !== undefined ? Number(body.sentimentScore) : scored.score;

    let autoEscalate = false;
    let targetRole = "manager";
    if (monitorId && monitorId !== "manual") {
      const monRows = await sql`
        SELECT auto_escalate_negative, escalation_target_role
        FROM social_listening_monitors
        WHERE id = ${monitorId}
          AND LOWER(tenant_slug) = ${tenantSlug}
        LIMIT 1;
      `;
      if (monRows && monRows.length > 0) {
        autoEscalate = Boolean(monRows[0].auto_escalate_negative);
        targetRole = String(monRows[0].escalation_target_role || "manager");
      }
    }

    const shouldEscalate = autoEscalate && sentiment === "negative";
    const status = shouldEscalate ? "escalated" : "new";
    const ticketId = shouldEscalate ? `esc_${randomUUID().slice(0, 8)}` : "";
    const mentionId = `soc_mnt_${randomUUID()}`;

    const [created] = await sql`
      INSERT INTO social_mentions (
        id, tenant_slug, monitor_id, platform, external_id, author_handle,
        content, permalink, sentiment, sentiment_score, escalated_to_role,
        escalation_ticket_id, status
      ) VALUES (
        ${mentionId}, ${tenantSlug}, ${monitorId}, ${platform}, ${externalId},
        ${authorHandle}, ${content}, ${permalink}, ${sentiment}, ${sentimentScore},
        ${shouldEscalate ? targetRole : ""}, ${ticketId}, ${status}
      )
      ON CONFLICT (LOWER(tenant_slug), platform, external_id)
      DO UPDATE SET
        content = EXCLUDED.content,
        sentiment = EXCLUDED.sentiment,
        sentiment_score = EXCLUDED.sentiment_score,
        updated_at = NOW()
      RETURNING *;
    `;

    if (shouldEscalate) {
      const inboxId = `soc_inb_${randomUUID()}`;
      const alertBody = `[Auto-Escalated to ${targetRole} · ${ticketId}] ${content}`;
      await sql`
        INSERT INTO social_inbox_messages (
          id, tenant_slug, account_id, platform, message_type, external_thread_id,
          external_message_id, sender_handle, sender_name, body, direction, sentiment, status
        ) VALUES (
          ${inboxId}, ${tenantSlug}, 'listening', ${platform}, 'mention',
          ${externalId}, ${`esc_${mentionId}`}, ${authorHandle}, ${authorHandle},
          ${alertBody}, 'inbound', ${sentiment}, 'escalated'
        )
        ON CONFLICT (LOWER(tenant_slug), platform, external_message_id) DO NOTHING;
      `;
    }

    return NextResponse.json({ success: true, mention: mapMentionRow(created) });
  }

  const name = String(body.name || "").trim();
  if (!name) {
    return NextResponse.json({ success: false, error: "Monitor name is required" }, { status: 400 });
  }

  const queryTerms = Array.isArray(body.queryTerms)
    ? body.queryTerms.map((t: any) => String(t || "").trim()).filter(Boolean)
    : String(body.queryTerms || "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

  const platforms = Array.isArray(body.platforms) && body.platforms.length > 0
    ? body.platforms.map((p: any) => String(p || "").toLowerCase().trim()).filter(Boolean)
    : ["instagram", "x", "facebook", "linkedin"];

  const id = `soc_mon_${randomUUID()}`;
  const [created] = await sql`
    INSERT INTO social_listening_monitors (
      id, tenant_slug, name, monitor_type, query_terms, platforms,
      auto_escalate_negative, escalation_target_role, is_active
    ) VALUES (
      ${id}, ${tenantSlug}, ${name}, ${String(body.monitorType || "keyword")},
      ${JSON.stringify(queryTerms)}::jsonb, ${JSON.stringify(platforms)}::jsonb,
      ${body.autoEscalateNegative !== false},
      ${String(body.escalationTargetRole || "dispatcher")},
      ${body.isActive !== false}
    )
    RETURNING *;
  `;

  return NextResponse.json({ success: true, monitor: mapMonitorRow(created) });
}
