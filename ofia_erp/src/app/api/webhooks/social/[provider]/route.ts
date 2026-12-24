import { NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import { ensureSocialTables } from "@/lib/social-db";
import { getSocialAdapter } from "@/lib/social-adapters";
import { evaluateAndTriggerAutomation } from "@/lib/social-automation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge") || "";
  const expectedToken = (process.env.META_WEBHOOK_VERIFY_TOKEN || "").trim();

  if (mode === "subscribe" && expectedToken && token === expectedToken) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ provider: string }> }
) {
  const { provider: rawProvider } = await params;
  const provider = (rawProvider || "").toLowerCase().trim();
  const adapter = getSocialAdapter(provider);

  const rawBody = await request.text();
  if (!adapter?.verifyWebhookSignature) {
    return NextResponse.json(
      { success: false, error: `Webhook verification not supported for '${provider}'.` },
      { status: 503 }
    );
  }

  const verified = adapter.verifyWebhookSignature(rawBody, request.headers);
  if (!verified) {
    return NextResponse.json({ success: false, error: "Invalid webhook signature" }, { status: 401 });
  }

  let payload: any = {};
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON payload" }, { status: 400 });
  }

  const url = new URL(request.url);
  const tenantSlug = (
    url.searchParams.get("tenant") ||
    request.headers.get("x-tenant-slug") ||
    payload?.tenantSlug ||
    ""
  )
    .toLowerCase()
    .trim();

  if (!tenantSlug) {
    return NextResponse.json(
      { success: false, error: "tenant parameter is required for webhook routing" },
      { status: 400 }
    );
  }

  const sql = await getTenantSql(tenantSlug);
  await ensureSocialTables(sql, tenantSlug);

  const results: any[] = [];

  // Handle Meta-style entries or normalized payload
  const entries = Array.isArray(payload?.entry) ? payload.entry : [];
  if (entries.length > 0) {
    for (const entry of entries) {
      for (const msg of entry?.messaging || []) {
        const text = msg?.message?.text;
        if (!text) continue;
        const res = await evaluateAndTriggerAutomation(sql, tenantSlug, {
          platform: provider,
          surface: "dm",
          externalMessageId: String(msg?.message?.mid || `dm_${Date.now()}`),
          externalThreadId: String(msg?.sender?.id || ""),
          senderHandle: String(msg?.sender?.id || "unknown"),
          body: String(text),
        });
        results.push(res);
      }
      for (const ch of entry?.changes || []) {
        const val = ch?.value;
        const text = val?.text || val?.message;
        if (!text) continue;
        const res = await evaluateAndTriggerAutomation(sql, tenantSlug, {
          platform: provider,
          surface: "comment",
          externalMessageId: String(val?.id || val?.comment_id || `cmt_${Date.now()}`),
          senderHandle: String(val?.from?.username || val?.from?.id || "unknown"),
          senderName: String(val?.from?.name || val?.from?.username || ""),
          body: String(text),
        });
        results.push(res);
      }
    }
  } else if (payload?.body) {
    const res = await evaluateAndTriggerAutomation(sql, tenantSlug, {
      platform: provider,
      surface: payload.surface === "dm" ? "dm" : "comment",
      externalMessageId: String(payload.externalMessageId || `wh_${Date.now()}`),
      externalThreadId: String(payload.externalThreadId || ""),
      senderHandle: String(payload.senderHandle || "unknown"),
      senderName: String(payload.senderName || ""),
      body: String(payload.body),
    });
    results.push(res);
  }

  return NextResponse.json({
    success: true,
    processed: results.length,
    results,
  });
}
