import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import {
  canPerformAecRole,
  hashCollaboratorToken,
  newAecId,
  resolveAecActor,
  resolveAecTenant,
} from "@/lib/aec-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAecTenant(request, undefined, "aec_client_portal");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const url = new URL(request.url);
  const projectId = (url.searchParams.get("projectId") || "").trim();

  const rows = await sql`
    SELECT id, project_id, collaborator_type, collaborator_name, collaborator_email,
           scope_json, expires_at, revoked_at, last_accessed_at, created_by, created_at
    FROM aec_external_links
    WHERE LOWER(tenant_slug) = ${tenantSlug}
      AND (${projectId === ""} OR project_id = ${projectId})
    ORDER BY created_at DESC;
  `;
  return NextResponse.json({ success: true, links: rows || [] });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_client_portal");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  if (!canPerformAecRole(actor, ["admin", "md", "general_manager", "manager"])) {
    return NextResponse.json({ success: false, error: "Insufficient permissions" }, { status: 403 });
  }

  const projectId = String(body.projectId || "").trim();
  const collaboratorName = String(body.collaboratorName || "").trim();
  const collaboratorEmail = String(body.collaboratorEmail || "").trim();
  if (!projectId || !collaboratorName || !collaboratorEmail) {
    return NextResponse.json(
      { success: false, error: "projectId, collaboratorName, and collaboratorEmail are required" },
      { status: 400 }
    );
  }

  const rawToken = randomBytes(24).toString("hex");
  const tokenHash = hashCollaboratorToken(rawToken);
  const daysValid = Math.min(90, Math.max(1, Number(body.daysValid || 30)));
  const expiresAt = new Date(Date.now() + daysValid * 86400_000).toISOString();
  const scope = Array.isArray(body.scope) ? body.scope : ["rfi_submit", "submittal_upload", "valuation_submit"];

  const [created] = await sql`
    INSERT INTO aec_external_links (
      id, tenant_slug, tenant_id, project_id, collaborator_type, collaborator_name,
      collaborator_email, token_hash, scope_json, expires_at, created_by
    ) VALUES (
      ${newAecId("aec_ext")}, ${tenantSlug}, ${tenantSlug}, ${projectId},
      ${String(body.collaboratorType || "contractor")}, ${collaboratorName}, ${collaboratorEmail},
      ${tokenHash}, ${JSON.stringify(scope)}::jsonb, ${expiresAt}, ${actor.name}
    )
    RETURNING id, project_id, collaborator_type, collaborator_name, collaborator_email, scope_json, expires_at, created_at;
  `;

  return NextResponse.json(
    {
      success: true,
      link: created,
      rawToken,
      collaboratePath: `/aec/collaborate/${rawToken}?tenant=${encodeURIComponent(tenantSlug)}`,
    },
    { status: 201 }
  );
}

export async function DELETE(request: Request) {
  const ctx = await resolveAecTenant(request, undefined, "aec_client_portal");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const url = new URL(request.url);
  const id = (url.searchParams.get("id") || "").trim();
  if (!id) return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });

  await sql`
    UPDATE aec_external_links SET revoked_at = NOW()
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
  `;
  return NextResponse.json({ success: true });
}
