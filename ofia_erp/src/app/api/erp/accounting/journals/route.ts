import { NextResponse } from "next/server";
import {
  extractAccountCode,
  findLockedPeriodForDate,
  normalizeIsoDate,
  recordAccountingAudit,
  resolveAccountingCompany,
  resolveAccountingTenant,
} from "@/lib/accounting-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAccountingTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const compCtx = await resolveAccountingCompany(request, sql, tenantSlug);
    if (!compCtx.ok) return compCtx.response;
    const { companyId, isConsolidated } = compCtx;

    const headers = isConsolidated
      ? await sql`
          SELECT *
          FROM accounting_journals
          WHERE LOWER(tenant_slug) = ${tenantSlug}
          ORDER BY created_at DESC
          LIMIT 500;
        `
      : await sql`
          SELECT *
          FROM accounting_journals
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND company_id = ${companyId}
          ORDER BY created_at DESC
          LIMIT 500;
        `;

    const lines = await sql`
      SELECT *
      FROM accounting_journal_lines
      WHERE LOWER(tenant_slug) = ${tenantSlug}
      ORDER BY created_at ASC;
    `;

    const linesByJournal = new Map<string, any[]>();
    for (const line of lines) {
      const list = linesByJournal.get(line.journal_id) || [];
      list.push(line);
      linesByJournal.set(line.journal_id, list);
    }

    const flattenedLines: any[] = [];
    const journals = headers.map((h: any) => {
      const jLines = linesByJournal.get(h.id) || [];
      for (const l of jLines) {
        flattenedLines.push({
          id: h.journal_number,
          journalId: h.id,
          lineId: l.id,
          date: h.entry_date,
          accountCode: l.account_code,
          accountName: l.account_name,
          reference: l.description || h.reference || h.description || "",
          debit: Number(l.base_debit || l.debit || 0),
          credit: Number(l.base_credit || l.credit || 0),
          originalDebit: Number(l.debit || 0),
          originalCredit: Number(l.credit || 0),
          currency: h.currency,
          exchangeRate: Number(h.exchange_rate || 1),
          companyId: h.company_id,
          department: l.department || "",
          project: l.project || "",
          costCentre: l.cost_centre || "",
          sourceModule: h.source_module,
          sourceId: h.source_id,
          status: h.status,
          preparedBy: h.prepared_by,
          approvedBy: h.approved_by || undefined,
          approvedAt: h.approved_at || undefined,
          reversedJournalId: h.reversed_journal_id || undefined,
        });
      }
      return {
        ...h,
        exchangeRate: Number(h.exchange_rate || 1),
        lines: jLines,
      };
    });

    return NextResponse.json({
      success: true,
      journals,
      lines: flattenedLines,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load journals" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAccountingTenant(request, body);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const compCtx = await resolveAccountingCompany(request, sql, tenantSlug, body, {
      requireSpecificCompany: true,
    });
    if (!compCtx.ok) return compCtx.response;
    const { companyId } = compCtx;

    const entryDate = normalizeIsoDate(String(body.entryDate || body.date || new Date().toISOString().slice(0, 10)));
    const reference = String(body.reference || "").trim();
    const description = String(body.description || "").trim();
    const currency = String(body.currency || "NGN").toUpperCase();
    const exchangeRate = Number(body.exchangeRate || 1);
    const rateDate = normalizeIsoDate(String(body.rateDate || entryDate));
    const rateSource = String(body.rateSource || "Manual");
    const sourceModule = String(body.sourceModule || "Manual");
    const sourceId = String(body.sourceId || "");
    const preparedBy = String(body.preparedBy || "Finance Preparer").trim();
    const idempotencyKey = String(body.idempotencyKey || "").trim();
    const rawLines = Array.isArray(body.lines) ? body.lines : [];

    if (!entryDate || rawLines.length < 2) {
      return NextResponse.json(
        { success: false, error: "Entry date and at least 2 posting lines are required" },
        { status: 400 }
      );
    }

    if (!(exchangeRate > 0)) {
      return NextResponse.json(
        { success: false, error: "Exchange rate must be greater than zero" },
        { status: 400 }
      );
    }

    if (idempotencyKey) {
      const existing = await sql`
        SELECT id, journal_number, status
        FROM accounting_journals
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND idempotency_key = ${idempotencyKey}
        LIMIT 1;
      `;
      if (existing.length > 0) {
        return NextResponse.json({
          success: true,
          id: existing[0].id,
          journalNumber: existing[0].journal_number,
          status: existing[0].status,
          deduplicated: true,
        });
      }
    }

    const lockedPeriod = await findLockedPeriodForDate(sql, tenantSlug, entryDate, companyId);
    if (lockedPeriod) {
      return NextResponse.json(
        {
          success: false,
          error: `Accounting period "${lockedPeriod.name}" (${lockedPeriod.start_date} to ${lockedPeriod.end_date}) is Locked. Posting to this date is blocked.`,
        },
        { status: 423 }
      );
    }

    let totalDebit = 0;
    let totalCredit = 0;
    for (const l of rawLines) {
      if (!l.accountName) {
        return NextResponse.json(
          { success: false, error: "Every posting line must select an account" },
          { status: 400 }
        );
      }
      totalDebit += Number(l.debit || 0);
      totalCredit += Number(l.credit || 0);
    }

    if (totalDebit <= 0 || Math.abs(totalDebit - totalCredit) >= 0.01) {
      return NextResponse.json(
        {
          success: false,
          error: `Unbalanced journal: Debits (${totalDebit.toFixed(2)}) must equal Credits (${totalCredit.toFixed(2)})`,
        },
        { status: 400 }
      );
    }

    const countRows = await sql`
      SELECT COUNT(*)::int AS cnt
      FROM accounting_journals
      WHERE LOWER(tenant_slug) = ${tenantSlug};
    `;
    const nextNum = Number(countRows[0]?.cnt || 0) + 1;
    const journalNumber =
      String(body.journalNumber || "").trim() ||
      `JRN-${String(nextNum).padStart(5, "0")}`;
    const journalId = `jrn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const initialStatus = "Pending Approval";

    await sql`
      INSERT INTO accounting_journals (
        id, tenant_slug, company_id, journal_number, entry_date, reference, description,
        source_module, source_id, currency, exchange_rate, rate_date, rate_source,
        status, prepared_by, idempotency_key
      ) VALUES (
        ${journalId}, ${tenantSlug}, ${companyId}, ${journalNumber}, ${entryDate},
        ${reference}, ${description}, ${sourceModule}, ${sourceId}, ${currency},
        ${exchangeRate}, ${rateDate}, ${rateSource}, ${initialStatus}, ${preparedBy}, ${idempotencyKey}
      );
    `;

    for (const l of rawLines) {
      const debit = Number(l.debit || 0);
      const credit = Number(l.credit || 0);
      if (debit === 0 && credit === 0) continue;
      const lineId = `jl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const accountName = String(l.accountName);
      const accountCode = String(l.accountCode || extractAccountCode(accountName));
      const baseDebit = Number((debit * exchangeRate).toFixed(2));
      const baseCredit = Number((credit * exchangeRate).toFixed(2));
      await sql`
        INSERT INTO accounting_journal_lines (
          id, tenant_slug, journal_id, account_code, account_name, description,
          debit, credit, base_debit, base_credit, department, project, cost_centre, counterparty
        ) VALUES (
          ${lineId}, ${tenantSlug}, ${journalId}, ${accountCode}, ${accountName},
          ${String(l.description || reference || description)},
          ${debit}, ${credit}, ${baseDebit}, ${baseCredit},
          ${String(l.department || "")}, ${String(l.project || "")},
          ${String(l.costCentre || "")}, ${String(l.counterparty || "")}
        );
      `;
    }

    await recordAccountingAudit(sql, {
      tenantSlug,
      companyId,
      actorName: preparedBy,
      action: `Submitted Journal ${journalNumber} for Approval`,
      section: "Journal Entries",
      entityId: journalId,
      details: `${currency} ${totalDebit.toFixed(2)} (Rate: ${exchangeRate}) · ${reference || description}`,
    });

    return NextResponse.json({
      success: true,
      id: journalId,
      journalNumber,
      status: initialStatus,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to create journal entry" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAccountingTenant(request, body);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const action = String(body.action || "").toLowerCase();
    const journalKey = String(body.journalId || body.id || "").trim();
    const actorName = String(body.actorName || "").trim();

    if (!journalKey || !action) {
      return NextResponse.json(
        { success: false, error: "journalId and action are required" },
        { status: 400 }
      );
    }

    const found = await sql`
      SELECT *
      FROM accounting_journals
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND (id = ${journalKey} OR journal_number = ${journalKey})
      LIMIT 1;
    `;
    if (found.length === 0) {
      return NextResponse.json(
        { success: false, error: "Journal entry not found" },
        { status: 404 }
      );
    }
    const journal = found[0];

    if (action === "approve") {
      if (journal.status === "Posted") {
        return NextResponse.json({ success: true, status: "Posted", deduplicated: true });
      }
      if (!actorName) {
        return NextResponse.json(
          { success: false, error: "Approver identity is required" },
          { status: 400 }
        );
      }
      if (
        journal.prepared_by &&
        journal.prepared_by.toLowerCase().trim() === actorName.toLowerCase().trim()
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Maker-Checker Violation: The preparer cannot approve their own journal entry.",
          },
          { status: 403 }
        );
      }
      const lockedPeriod = await findLockedPeriodForDate(
        sql,
        tenantSlug,
        journal.entry_date,
        journal.company_id
      );
      if (lockedPeriod) {
        return NextResponse.json(
          {
            success: false,
            error: `Period "${lockedPeriod.name}" is Locked. Cannot post journal dated ${journal.entry_date}.`,
          },
          { status: 423 }
        );
      }

      await sql`
        UPDATE accounting_journals
        SET status = 'Posted',
            approved_by = ${actorName},
            approved_at = NOW(),
            updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND id = ${journal.id};
      `;

      await recordAccountingAudit(sql, {
        tenantSlug,
        companyId: journal.company_id,
        actorName,
        action: `Approved & Posted Journal ${journal.journal_number}`,
        section: "Journal Entries",
        entityId: journal.id,
        details: `Prepared by ${journal.prepared_by}`,
      });

      return NextResponse.json({ success: true, status: "Posted" });
    }

    if (action === "reject") {
      if (journal.status === "Posted") {
        return NextResponse.json(
          { success: false, error: "Posted journals cannot be rejected; create a reversal instead." },
          { status: 409 }
        );
      }
      const reason = String(body.reason || "Rejected by checker");
      await sql`
        UPDATE accounting_journals
        SET status = 'Rejected',
            rejected_by = ${actorName || "Chief Accountant"},
            rejected_reason = ${reason},
            updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND id = ${journal.id};
      `;

      await recordAccountingAudit(sql, {
        tenantSlug,
        companyId: journal.company_id,
        actorName: actorName || "Chief Accountant",
        action: `Rejected Journal ${journal.journal_number}`,
        section: "Journal Entries",
        entityId: journal.id,
        details: reason,
      });

      return NextResponse.json({ success: true, status: "Rejected" });
    }

    if (action === "reverse") {
      if (journal.status !== "Posted") {
        return NextResponse.json(
          { success: false, error: "Only Posted journals can be reversed" },
          { status: 409 }
        );
      }
      if (journal.reversed_journal_id) {
        return NextResponse.json(
          { success: false, error: "This journal has already been reversed" },
          { status: 409 }
        );
      }

      const reversalDate = normalizeIsoDate(
        String(body.reversalDate || new Date().toISOString().slice(0, 10))
      );
      const lockedPeriod = await findLockedPeriodForDate(
        sql,
        tenantSlug,
        reversalDate,
        journal.company_id
      );
      if (lockedPeriod) {
        return NextResponse.json(
          {
            success: false,
            error: `Period "${lockedPeriod.name}" is Locked for reversal date ${reversalDate}.`,
          },
          { status: 423 }
        );
      }

      const origLines = await sql`
        SELECT * FROM accounting_journal_lines
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND journal_id = ${journal.id};
      `;

      const countRows = await sql`
        SELECT COUNT(*)::int AS cnt FROM accounting_journals WHERE LOWER(tenant_slug) = ${tenantSlug};
      `;
      const revNumber = `REV-${String(Number(countRows[0]?.cnt || 0) + 1).padStart(5, "0")}`;
      const revId = `jrn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const preparer = actorName || "Finance Preparer";

      await sql`
        INSERT INTO accounting_journals (
          id, tenant_slug, company_id, journal_number, entry_date, reference, description,
          source_module, source_id, currency, exchange_rate, rate_date, rate_source,
          status, prepared_by, reversed_journal_id
        ) VALUES (
          ${revId}, ${tenantSlug}, ${journal.company_id}, ${revNumber}, ${reversalDate},
          ${`Reversal of ${journal.journal_number}`},
          ${String(body.reason || `Reversal of ${journal.journal_number}`)},
          'Reversal', ${journal.id}, ${journal.currency}, ${journal.exchange_rate},
          ${journal.rate_date}, ${journal.rate_source}, 'Pending Approval', ${preparer}, ${journal.id}
        );
      `;

      for (const l of origLines) {
        const lineId = `jl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        await sql`
          INSERT INTO accounting_journal_lines (
            id, tenant_slug, journal_id, account_code, account_name, description,
            debit, credit, base_debit, base_credit, department, project, cost_centre, counterparty
          ) VALUES (
            ${lineId}, ${tenantSlug}, ${revId}, ${l.account_code}, ${l.account_name},
            ${`Reversal: ${l.description || ""}`},
            ${l.credit}, ${l.debit}, ${l.base_credit}, ${l.base_debit},
            ${l.department}, ${l.project}, ${l.cost_centre}, ${l.counterparty}
          );
        `;
      }

      await sql`
        UPDATE accounting_journals
        SET reversed_journal_id = ${revId}, updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${journal.id};
      `;

      await recordAccountingAudit(sql, {
        tenantSlug,
        companyId: journal.company_id,
        actorName: preparer,
        action: `Created Reversal ${revNumber} for ${journal.journal_number}`,
        section: "Journal Entries",
        entityId: revId,
        details: String(body.reason || "Reversal entry pending checker approval"),
      });

      return NextResponse.json({ success: true, reversalId: revId, journalNumber: revNumber });
    }

    return NextResponse.json(
      { success: false, error: `Unsupported action: ${action}` },
      { status: 400 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update journal" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const ctx = await resolveAccountingTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const url = new URL(request.url);
    const id = (url.searchParams.get("id") || "").trim();
    const actorName = url.searchParams.get("actorName") || "Accountant";

    if (!id) {
      return NextResponse.json(
        { success: false, error: "id query parameter is required" },
        { status: 400 }
      );
    }

    const found = await sql`
      SELECT id, journal_number, status, company_id
      FROM accounting_journals
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND (id = ${id} OR journal_number = ${id})
      LIMIT 1;
    `;
    if (found.length === 0) {
      return NextResponse.json({ success: false, error: "Journal not found" }, { status: 404 });
    }
    if (found[0].status === "Posted") {
      return NextResponse.json(
        {
          success: false,
          error: "Posted journal entries are immutable and cannot be deleted. Create a reversal entry instead.",
        },
        { status: 409 }
      );
    }

    await sql`
      DELETE FROM accounting_journal_lines
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND journal_id = ${found[0].id};
    `;
    await sql`
      DELETE FROM accounting_journals
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${found[0].id};
    `;

    await recordAccountingAudit(sql, {
      tenantSlug,
      companyId: found[0].company_id,
      actorName,
      action: `Deleted Unposted Journal ${found[0].journal_number}`,
      section: "Journal Entries",
      entityId: found[0].id,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to delete journal" },
      { status: 500 }
    );
  }
}
