import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function verifyMetaSignature(rawBody: string, headerVal: string | null, appSecret: string): boolean {
  if (!headerVal || !headerVal.startsWith("sha256=")) return false;
  const expected = "sha256=" + crypto.createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(headerVal, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Meta WhatsApp Business Cloud API Webhook Verification (GET)
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge") || "";
  const expectedToken = (
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN ||
    process.env.META_WEBHOOK_VERIFY_TOKEN ||
    ""
  ).trim();

  if (mode === "subscribe" && expectedToken && token === expectedToken) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  return NextResponse.json(
    { success: false, error: "Webhook verification failed" },
    { status: 403 }
  );
}

/**
 * Meta WhatsApp Business Cloud API Webhook Events (POST)
 * Handles delivery status updates, template approval events, and inbound messages.
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const appSecret = (process.env.WHATSAPP_APP_SECRET || process.env.META_APP_SECRET || "").trim();

  if (appSecret) {
    const signature = request.headers.get("x-hub-signature-256");
    if (!verifyMetaSignature(rawBody, signature, appSecret)) {
      return NextResponse.json(
        { success: false, error: "Invalid webhook signature" },
        { status: 401 }
      );
    }
  }

  let payload: any = {};
  try {
    payload = JSON.parse(rawBody || "{}");
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  let statusesProcessed = 0;
  let messagesProcessed = 0;
  let templateUpdates = 0;

  const entries = Array.isArray(payload?.entry) ? payload.entry : [];
  for (const entry of entries) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];
    for (const ch of changes) {
      const field = String(ch?.field || "");
      const value = ch?.value || {};

      if (field === "message_template_status_update") {
        templateUpdates += 1;
        console.log(
          `[WhatsApp Webhook][Template] name=${value.message_template_name || ""} event=${value.event || ""} reason=${value.reason || ""}`
        );
        continue;
      }

      const statuses = Array.isArray(value?.statuses) ? value.statuses : [];
      for (const s of statuses) {
        statusesProcessed += 1;
        console.log(
          `[WhatsApp Webhook][Status] id=${s?.id || ""} recipient=${s?.recipient_id || ""} status=${s?.status || ""}`,
          s?.errors ? JSON.stringify(s.errors) : ""
        );
      }

      const messages = Array.isArray(value?.messages) ? value.messages : [];
      for (const m of messages) {
        messagesProcessed += 1;
        const preview = m?.text?.body ? String(m.text.body).slice(0, 120) : "";
        console.log(
          `[WhatsApp Webhook][Inbound] from=${m?.from || ""} id=${m?.id || ""} type=${m?.type || ""} body="${preview}"`
        );
      }
    }
  }

  return NextResponse.json({
    success: true,
    statusesProcessed,
    messagesProcessed,
    templateUpdates,
  });
}
