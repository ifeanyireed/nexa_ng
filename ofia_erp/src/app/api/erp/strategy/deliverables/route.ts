import { NextResponse } from "next/server";
import {
  canManageDepartment,
  isExecutive,
  recalculateMissionProgress,
  recordStrategyAudit,
  resolveStrategyActor,
  resolveStrategyTenant,
} from "@/lib/strategy-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveStrategyTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const actor = await resolveStrategyActor(request, sql, tenantSlug);

  try {
    const [allDeliverables, dependencies, contributors, evidence, comments] = await Promise.all([
      sql`SELECT * FROM strategy_deliverables WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY due_date ASC, created_at DESC;`,
      sql`SELECT * FROM strategy_deliverable_dependencies WHERE LOWER(tenant_slug) = ${tenantSlug};`,
      sql`SELECT * FROM strategy_deliverable_contributors WHERE LOWER(tenant_slug) = ${tenantSlug};`,
      sql`SELECT * FROM strategy_deliverable_evidence WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`,
      sql`SELECT * FROM strategy_deliverable_comments WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at ASC;`,
    ]);

    const role = actor.role.toLowerCase();
    const visible = allDeliverables.filter((d: any) => {
      if (isExecutive(actor)) return true;
      if (role === "manager") return canManageDepartment(actor, d.department_code);
      const isContrib = contributors.some((c: any) => c.deliverable_id === d.id && c.user_id === actor.id);
      return d.accountable_owner_id === actor.id || isContrib;
    });

    // Compute workload per owner
    const workloadMap = new Map<string, any>();
    const now = Date.now();
    const in7Days = now + 7 * 86400_000;
    for (const d of visible) {
      if (d.status === "cancelled" || d.status === "approved") continue;
      const key = String(d.accountable_owner_id);
      const entry = workloadMap.get(key) || {
        ownerId: key,
        ownerName: d.accountable_owner_name || key,
        departmentCode: d.department_code,
        activeCount: 0,
        highPriorityCount: 0,
        dueSoonCount: 0,
        overdueCount: 0,
      };
      entry.activeCount += 1;
      if (d.priority === "high" || d.priority === "critical") entry.highPriorityCount += 1;
      const dueMs = new Date(d.due_date).getTime();
      if (!isNaN(dueMs)) {
        if (dueMs < now || d.status === "overdue") entry.overdueCount += 1;
        else if (dueMs <= in7Days) entry.dueSoonCount += 1;
      }
      workloadMap.set(key, entry);
    }

    return NextResponse.json({
      success: true,
      deliverables: visible,
      dependencies,
      contributors,
      evidence,
      comments,
      workload: Array.from(workloadMap.values()),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load deliverables" },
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

  const kind = String(body.kind || "deliverable");

  try {
    if (kind === "deliverable") {
      const deptCode = String(body.departmentCode || actor.department || "").trim();
      if (!isExecutive(actor) && !canManageDepartment(actor, deptCode)) {
        return NextResponse.json(
          { success: false, error: "Forbidden: only department heads or executives can create deliverables." },
          { status: 403 }
        );
      }
      const ownerId = String(body.accountableOwnerId || "").trim();
      if (!ownerId) {
        return NextResponse.json(
          { success: false, error: "Every deliverable requires exactly one accountableOwnerId." },
          { status: 400 }
        );
      }
      const id = `del-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await sql`
        INSERT INTO strategy_deliverables (
          id, tenant_slug, department_mission_id, department_code, milestone_id, crm_campaign_id,
          title, description, expected_outputs, acceptance_criteria, deliverable_type,
          planned_target_value, planned_target_unit, weight, accountable_owner_id, accountable_owner_name,
          reviewer_id, created_by_id, priority, status, start_date, due_date
        ) VALUES (
          ${id}, ${tenantSlug}, ${String(body.departmentMissionId || "")}, ${deptCode},
          ${String(body.milestoneId || "")}, ${String(body.crmCampaignId || "")},
          ${String(body.title || "").trim()}, ${String(body.description || "")},
          ${String(body.expectedOutputs || "")}, ${String(body.acceptanceCriteria || "")},
          ${String(body.deliverableType || "quantitative")},
          ${Number(body.plannedTargetValue || 0)}, ${String(body.plannedTargetUnit || "")},
          ${Number(body.weight || 10)}, ${ownerId}, ${String(body.accountableOwnerName || ownerId)},
          ${String(body.reviewerId || actor.id)}, ${actor.id}, ${String(body.priority || "medium")},
          ${String(body.status || "not_started")}, ${body.startDate ? String(body.startDate) : null},
          ${String(body.dueDate)}
        );
      `;
      await recordStrategyAudit(sql, tenantSlug, {
        actorId: actor.id,
        actorRole: actor.role,
        entityType: "deliverable",
        entityId: id,
        action: "create",
        afterState: body,
      });
      return NextResponse.json({ success: true, id }, { status: 201 });
    }

    if (kind === "evidence") {
      const id = `evd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await sql`
        INSERT INTO strategy_deliverable_evidence (
          id, tenant_slug, deliverable_id, uploaded_by_id, file_url, link_url, crm_record_ref, accounting_record_ref, file_name, evidence_type, notes
        ) VALUES (
          ${id}, ${tenantSlug}, ${String(body.deliverableId)}, ${actor.id},
          ${String(body.fileUrl || "")}, ${String(body.linkUrl || "")},
          ${String(body.crmRecordRef || "")}, ${String(body.accountingRecordRef || "")},
          ${String(body.fileName || "")}, ${String(body.evidenceType || "file")}, ${String(body.notes || "")}
        );
      `;
      return NextResponse.json({ success: true, id }, { status: 201 });
    }

    if (kind === "comment") {
      const id = `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await sql`
        INSERT INTO strategy_deliverable_comments (
          id, tenant_slug, deliverable_id, author_id, author_name, event_type, body
        ) VALUES (
          ${id}, ${tenantSlug}, ${String(body.deliverableId)}, ${actor.id}, ${actor.name},
          ${String(body.eventType || "comment")}, ${String(body.body || "").trim()}
        );
      `;
      return NextResponse.json({ success: true, id }, { status: 201 });
    }

    if (kind === "dependency") {
      const delivId = String(body.deliverableId || "");
      const depId = String(body.dependsOnDeliverableId || "");
      if (!delivId || !depId || delivId === depId) {
        return NextResponse.json({ success: false, error: "Invalid dependency pair." }, { status: 400 });
      }
      // Acyclic DFS check: ensure delivId is not reachable from depId
      const existingDeps = await sql`
        SELECT deliverable_id, depends_on_deliverable_id
        FROM strategy_deliverable_dependencies
        WHERE LOWER(tenant_slug) = ${tenantSlug};
      `;
      const adj = new Map<string, string[]>();
      for (const row of existingDeps) {
        const list = adj.get(row.deliverable_id) || [];
        list.push(row.depends_on_deliverable_id);
        adj.set(row.deliverable_id, list);
      }
      const stack = [depId];
      const visited = new Set<string>();
      while (stack.length > 0) {
        const curr = stack.pop()!;
        if (curr === delivId) {
          return NextResponse.json({ success: false, error: "Dependency cycle detected." }, { status: 400 });
        }
        if (visited.has(curr)) continue;
        visited.add(curr);
        for (const nxt of adj.get(curr) || []) stack.push(nxt);
      }

      const id = `dep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await sql`
        INSERT INTO strategy_deliverable_dependencies (id, tenant_slug, deliverable_id, depends_on_deliverable_id)
        VALUES (${id}, ${tenantSlug}, ${delivId}, ${depId})
        ON CONFLICT (tenant_slug, deliverable_id, depends_on_deliverable_id) DO NOTHING;
      `;
      return NextResponse.json({ success: true, id }, { status: 201 });
    }

    if (kind === "contributor") {
      const delivId = String(body.deliverableId || "");
      const userId = String(body.userId || "").trim();
      const userName = String(body.userName || userId);
      if (!delivId || !userId) {
        return NextResponse.json({ success: false, error: "deliverableId and userId are required." }, { status: 400 });
      }
      const id = `ctr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await sql`
        INSERT INTO strategy_deliverable_contributors (id, tenant_slug, deliverable_id, user_id, user_name, contribution_role)
        VALUES (${id}, ${tenantSlug}, ${delivId}, ${userId}, ${userName}, ${String(body.roleNote || "Contributor")})
        ON CONFLICT (tenant_slug, deliverable_id, user_id) DO NOTHING;
      `;
      return NextResponse.json({ success: true, id }, { status: 201 });
    }

    return NextResponse.json({ success: false, error: "Unsupported kind" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save deliverable record" },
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

  try {
    const id = String(body.id || "");
    const rows = await sql`
      SELECT * FROM strategy_deliverables WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id} LIMIT 1;
    `;
    if (rows.length === 0) {
      return NextResponse.json({ success: false, error: "Deliverable not found" }, { status: 404 });
    }
    const d = rows[0];
    const nextStatus = String(body.status || d.status);

    // Prevent self-approval
    if (nextStatus === "approved" && d.accountable_owner_id === actor.id && !isExecutive(actor)) {
      return NextResponse.json(
        { success: false, error: "Employees cannot self-approve deliverables requiring independent review." },
        { status: 403 }
      );
    }

    // Only dept head or executive can approve/return
    if (["approved", "changes_requested"].includes(nextStatus) && !isExecutive(actor) && !canManageDepartment(actor, d.department_code)) {
      return NextResponse.json(
        { success: false, error: "Only your department head or executive management can approve or request changes." },
        { status: 403 }
      );
    }

    await sql`
      UPDATE strategy_deliverables
      SET title = ${body.title !== undefined ? String(body.title).trim() : d.title},
          description = ${body.description !== undefined ? String(body.description) : d.description},
          priority = ${body.priority !== undefined ? String(body.priority) : d.priority},
          weight = ${body.weight !== undefined ? Number(body.weight) : d.weight},
          accountable_owner_id = ${body.accountableOwnerId !== undefined ? String(body.accountableOwnerId) : d.accountable_owner_id},
          accountable_owner_name = ${body.accountableOwnerName !== undefined ? String(body.accountableOwnerName) : d.accountable_owner_name},
          crm_campaign_id = ${body.crmCampaignId !== undefined ? String(body.crmCampaignId) : d.crm_campaign_id},
          milestone_id = ${body.milestoneId !== undefined ? String(body.milestoneId) : d.milestone_id},
          expected_outputs = ${body.expectedOutputs !== undefined ? String(body.expectedOutputs) : d.expected_outputs},
          acceptance_criteria = ${body.acceptanceCriteria !== undefined ? String(body.acceptanceCriteria) : d.acceptance_criteria},
          status = ${nextStatus},
          submitted_result_value = ${body.submittedResultValue !== undefined ? Number(body.submittedResultValue) : d.submitted_result_value},
          submitted_result_notes = ${body.submittedResultNotes !== undefined ? String(body.submittedResultNotes) : d.submitted_result_notes},
          approved_result_value = ${nextStatus === "approved" && body.approvedResultValue !== undefined ? Number(body.approvedResultValue) : d.approved_result_value},
          quality_rating = ${body.qualityRating !== undefined ? Number(body.qualityRating) : d.quality_rating},
          blocker_reason = ${body.blockerReason !== undefined ? String(body.blockerReason) : d.blocker_reason},
          escalated_to_gm = ${body.escalatedToGm !== undefined ? Boolean(body.escalatedToGm) : d.escalated_to_gm},
          escalation_notes = ${body.escalationNotes !== undefined ? String(body.escalationNotes) : d.escalation_notes},
          due_date = ${body.dueDate ? String(body.dueDate) : d.due_date},
          submitted_at = ${nextStatus === "submitted_for_review" ? new Date().toISOString() : d.submitted_at},
          approved_at = ${nextStatus === "approved" ? new Date().toISOString() : d.approved_at},
          approved_by = ${nextStatus === "approved" ? actor.id : d.approved_by},
          updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
    `;

    await recordStrategyAudit(sql, tenantSlug, {
      actorId: actor.id,
      actorRole: actor.role,
      entityType: "deliverable",
      entityId: id,
      action: `status_${nextStatus}`,
      beforeState: { status: d.status, dueDate: d.due_date },
      afterState: body,
      reason: String(body.reason || ""),
    });

    // Automatically recalculate parent mission progress when approved
    if (nextStatus === "approved" && d.department_mission_id) {
      const dm = await sql`
        SELECT mission_id FROM strategy_department_missions
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${d.department_mission_id} LIMIT 1;
      `;
      if (dm.length > 0 && dm[0].mission_id) {
        await recalculateMissionProgress(sql, tenantSlug, dm[0].mission_id);
      }
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update deliverable" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const ctx = await resolveStrategyTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const actor = await resolveStrategyActor(request, sql, tenantSlug);

  try {
    const url = new URL(request.url);
    const kind = url.searchParams.get("kind") || "";
    const id = url.searchParams.get("id") || "";
    if (!id) return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });

    if (kind === "dependency") {
      await sql`DELETE FROM strategy_deliverable_dependencies WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;
    } else if (kind === "contributor") {
      await sql`DELETE FROM strategy_deliverable_contributors WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;
    } else if (kind === "deliverable" && isExecutive(actor)) {
      await sql`DELETE FROM strategy_deliverables WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;
    } else {
      return NextResponse.json({ success: false, error: "Forbidden or unsupported delete kind" }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Failed to delete" }, { status: 500 });
  }
}
