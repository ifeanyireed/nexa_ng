import { NextResponse } from "next/server";
import { resolveVoiceTenant } from "@/lib/voice-db";
import { executeVoiceErpTool } from "@/lib/voice-tools";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ toolName: string }> }
) {
  const { toolName } = await params;
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const tenantRes = await resolveVoiceTenant(request, body);
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const agentId = String(body.agentId || "").trim();
  const callSessionId = String(body.callSessionId || "").trim();
  const args = body.args && typeof body.args === "object" ? body.args : body;

  if (agentId) {
    const rows = await sql`
      SELECT permitted_tools_json
      FROM voice_agents
      WHERE id = ${agentId}
        AND LOWER(tenant_slug) = ${tenantSlug}
      LIMIT 1;
    `;
    if (!rows || rows.length === 0) {
      return NextResponse.json({ success: false, error: "Voice agent not found" }, { status: 404 });
    }
    const permitted: string[] = Array.isArray(rows[0].permitted_tools_json)
      ? rows[0].permitted_tools_json
      : [];
    if (permitted.length > 0 && !permitted.includes(toolName)) {
      return NextResponse.json(
        {
          success: false,
          error: `Tool '${toolName}' is not permitted for this AI Employee.`,
        },
        { status: 403 }
      );
    }
  }

  try {
    const result = await executeVoiceErpTool({
      sql,
      tenantSlug,
      toolName,
      args,
      agentId: agentId || undefined,
      callSessionId: callSessionId || undefined,
    });
    return NextResponse.json({ success: true, toolName, result });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Tool execution failed" },
      { status: 400 }
    );
  }
}
