import { NextResponse } from "next/server";
import {
  cloneCoaBetweenCompanies,
  ensurePrimaryCompanyAndMigrateDefaults,
  migrateDefaultRecordsToPrimary,
  recordAccountingAudit,
  resolveAccountingTenant,
} from "@/lib/accounting-db";

export const dynamic = "force-dynamic";

function mapCompanyDto(c: any, countsMap?: Map<string, any>) {
  const counts = countsMap?.get(c.id) || {
    coa: 0,
    journals: 0,
    invoices: 0,
    expenses: 0,
    banks: 0,
  };
  return {
    id: c.id,
    code: c.code,
    name: c.name,
    legalName: c.legal_name || "",
    rcNumber: c.rc_number || "",
    tin: c.tin || "",
    baseCurrency: c.base_currency || "NGN",
    fiscalYearStartMonth: Number(c.fiscal_year_start_month || 1),
    coaMode: c.coa_mode === "independent" ? "independent" : "shared",
    isParent: Boolean(c.is_parent),
    status: c.status || "Active",
    description: c.description || "",
    createdAt: c.created_at,
    counts,
  };
}

export async function GET(request: Request) {
  const ctx = await resolveAccountingTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const { primaryCompany, companies } =
      await ensurePrimaryCompanyAndMigrateDefaults(sql, tenantSlug);

    const [coaCounts, jrnCounts, invCounts, expCounts, bankCounts, defCounts] =
      await Promise.all([
        sql`SELECT company_id, COUNT(*)::int AS cnt FROM accounting_coa WHERE LOWER(tenant_slug) = ${tenantSlug} GROUP BY company_id;`,
        sql`SELECT company_id, COUNT(*)::int AS cnt FROM accounting_journals WHERE LOWER(tenant_slug) = ${tenantSlug} GROUP BY company_id;`,
        sql`SELECT company_id, COUNT(*)::int AS cnt FROM accounting_invoices WHERE LOWER(tenant_slug) = ${tenantSlug} GROUP BY company_id;`,
        sql`SELECT company_id, COUNT(*)::int AS cnt FROM accounting_expenses WHERE LOWER(tenant_slug) = ${tenantSlug} GROUP BY company_id;`,
        sql`SELECT company_id, COUNT(*)::int AS cnt FROM accounting_bank_accounts WHERE LOWER(tenant_slug) = ${tenantSlug} GROUP BY company_id;`,
        sql`
          SELECT
            (SELECT COUNT(*)::int FROM accounting_coa WHERE LOWER(tenant_slug) = ${tenantSlug} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)) +
            (SELECT COUNT(*)::int FROM accounting_journals WHERE LOWER(tenant_slug) = ${tenantSlug} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)) +
            (SELECT COUNT(*)::int FROM accounting_invoices WHERE LOWER(tenant_slug) = ${tenantSlug} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)) +
            (SELECT COUNT(*)::int FROM accounting_expenses WHERE LOWER(tenant_slug) = ${tenantSlug} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)) +
            (SELECT COUNT(*)::int FROM accounting_bank_accounts WHERE LOWER(tenant_slug) = ${tenantSlug} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL))
            AS cnt;
        `,
      ]);

    const countsMap = new Map<string, any>();
    const ensureEntry = (cid: string) => {
      if (!countsMap.has(cid)) {
        countsMap.set(cid, { coa: 0, journals: 0, invoices: 0, expenses: 0, banks: 0 });
      }
      return countsMap.get(cid);
    };

    for (const r of coaCounts) ensureEntry(r.company_id).coa = Number(r.cnt || 0);
    for (const r of jrnCounts) ensureEntry(r.company_id).journals = Number(r.cnt || 0);
    for (const r of invCounts) ensureEntry(r.company_id).invoices = Number(r.cnt || 0);
    for (const r of expCounts) ensureEntry(r.company_id).expenses = Number(r.cnt || 0);
    for (const r of bankCounts) ensureEntry(r.company_id).banks = Number(r.cnt || 0);

    const subsidiaries = companies.filter((c) => !c.is_parent);
    const allIndependent =
      subsidiaries.length > 0 && subsidiaries.every((s) => s.coa_mode === "independent");

    return NextResponse.json({
      success: true,
      primaryCompanyId: primaryCompany.id,
      companies: companies.map((c) => mapCompanyDto(c, countsMap)),
      defaultCoaMode: allIndependent ? "independent" : "shared",
      legacyDefaultCount: Number(defCounts?.[0]?.cnt || 0),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load companies" },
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
    const action = String(body.action || "").trim();
    const actorName = String(body.actorName || "Chief Accountant").trim();
    const { primaryCompany, companies } =
      await ensurePrimaryCompanyAndMigrateDefaults(sql, tenantSlug);

    if (action === "migrate-defaults") {
      const targetCompanyId =
        body.targetCompanyId && companies.some((c) => c.id === body.targetCompanyId)
          ? String(body.targetCompanyId)
          : primaryCompany.id;

      const migrationResult = await migrateDefaultRecordsToPrimary(
        sql,
        tenantSlug,
        targetCompanyId
      );

      await recordAccountingAudit(sql, {
        tenantSlug,
        companyId: targetCompanyId,
        actorName,
        action: `Migrated Legacy 'default' Records to Primary Company (${targetCompanyId})`,
        section: "Companies & Subsidiaries",
        entityId: targetCompanyId,
        details: `Total migrated: ${migrationResult.totalMigrated}`,
      });

      return NextResponse.json({
        success: true,
        primaryCompanyId: targetCompanyId,
        migrated: migrationResult,
      });
    }

    if (action === "clone-coa") {
      const sourceCompanyId = String(body.sourceCompanyId || primaryCompany.id).trim();
      const targetCompanyId = String(body.targetCompanyId || "").trim();
      if (!targetCompanyId) {
        return NextResponse.json(
          { success: false, error: "targetCompanyId is required" },
          { status: 400 }
        );
      }

      const clonedCount = await cloneCoaBetweenCompanies(
        sql,
        tenantSlug,
        sourceCompanyId,
        targetCompanyId
      );

      await recordAccountingAudit(sql, {
        tenantSlug,
        companyId: targetCompanyId,
        actorName,
        action: `Cloned Chart of Accounts (${clonedCount} accounts)`,
        section: "Companies & Subsidiaries",
        entityId: targetCompanyId,
        details: `Source: ${sourceCompanyId} -> Target: ${targetCompanyId}`,
      });

      return NextResponse.json({ success: true, clonedCount });
    }

    // Create new subsidiary / company
    const name = String(body.name || "").trim();
    const code = String(body.code || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, "");

    if (!name || !code) {
      return NextResponse.json(
        { success: false, error: "Company name and code are required" },
        { status: 400 }
      );
    }

    const existingCode = await sql`
      SELECT id FROM accounting_companies
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND UPPER(code) = ${code}
      LIMIT 1;
    `;
    if (existingCode.length > 0) {
      return NextResponse.json(
        { success: false, error: `Company code "${code}" already exists` },
        { status: 409 }
      );
    }

    const isParent = Boolean(body.isParent);
    const coaMode: "shared" | "independent" =
      isParent || body.coaMode === "independent" ? "independent" : "shared";
    const baseCurrency = String(body.baseCurrency || "NGN").trim().toUpperCase();
    const fiscalYearStartMonth = Math.min(
      12,
      Math.max(1, Number(body.fiscalYearStartMonth || 1) || 1)
    );
    const id = `comp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    if (isParent) {
      await sql`
        UPDATE accounting_companies
        SET is_parent = FALSE, updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug};
      `;
    }

    await sql`
      INSERT INTO accounting_companies (
        id, tenant_slug, code, name, legal_name, rc_number, tin,
        base_currency, fiscal_year_start_month, coa_mode, is_parent, status, description
      ) VALUES (
        ${id}, ${tenantSlug}, ${code}, ${name},
        ${String(body.legalName || "").trim()},
        ${String(body.rcNumber || "").trim()},
        ${String(body.tin || "").trim()},
        ${baseCurrency}, ${fiscalYearStartMonth}, ${coaMode}, ${isParent},
        'Active', ${String(body.description || "").trim()}
      );
    `;

    let clonedCoaCount = 0;
    if (coaMode === "independent" && body.cloneParentCoa !== false) {
      const sourceId = String(body.cloneCoaFromCompanyId || primaryCompany.id);
      clonedCoaCount = await cloneCoaBetweenCompanies(sql, tenantSlug, sourceId, id);
    }

    await recordAccountingAudit(sql, {
      tenantSlug,
      companyId: id,
      actorName,
      action: `Created Subsidiary ${code} - ${name}`,
      section: "Companies & Subsidiaries",
      entityId: id,
      details: `Currency: ${baseCurrency}, COA Mode: ${coaMode}, Cloned COA: ${clonedCoaCount}`,
    });

    const createdRows = await sql`
      SELECT * FROM accounting_companies
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
      LIMIT 1;
    `;

    return NextResponse.json({
      success: true,
      id,
      clonedCoaCount,
      company: createdRows[0] ? mapCompanyDto(createdRows[0]) : { id, code, name },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to process company request" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAccountingTenant(request, body);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const actorName = String(body.actorName || "Chief Accountant").trim();
    const { primaryCompany } = await ensurePrimaryCompanyAndMigrateDefaults(sql, tenantSlug);

    if (body.action === "set-global-coa-mode") {
      const mode: "shared" | "independent" =
        body.coaMode === "independent" ? "independent" : "shared";

      await sql`
        UPDATE accounting_companies
        SET coa_mode = ${mode}, updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND is_parent = FALSE;
      `;

      let totalCloned = 0;
      if (mode === "independent" && body.cloneParentCoa !== false) {
        const subs = await sql`
          SELECT id FROM accounting_companies
          WHERE LOWER(tenant_slug) = ${tenantSlug} AND is_parent = FALSE;
        `;
        for (const s of subs) {
          const existing = await sql`
            SELECT COUNT(*)::int AS cnt FROM accounting_coa
            WHERE LOWER(tenant_slug) = ${tenantSlug} AND company_id = ${s.id};
          `;
          if (Number(existing?.[0]?.cnt || 0) === 0) {
            totalCloned += await cloneCoaBetweenCompanies(
              sql,
              tenantSlug,
              primaryCompany.id,
              s.id
            );
          }
        }
      }

      await recordAccountingAudit(sql, {
        tenantSlug,
        companyId: primaryCompany.id,
        actorName,
        action: `Updated Global Subsidiary COA Policy to "${mode}"`,
        section: "Companies & Subsidiaries",
        details: `Cloned accounts to empty independent subsidiaries: ${totalCloned}`,
      });

      return NextResponse.json({ success: true, mode, totalCloned });
    }

    const id = String(body.id || "").trim();
    if (!id) {
      return NextResponse.json(
        { success: false, error: "Company id is required" },
        { status: 400 }
      );
    }

    const existingRows = await sql`
      SELECT * FROM accounting_companies
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
      LIMIT 1;
    `;
    if (existingRows.length === 0) {
      return NextResponse.json(
        { success: false, error: "Company not found" },
        { status: 404 }
      );
    }
    const existing = existingRows[0];

    const name = String(body.name ?? existing.name).trim();
    const code = String(body.code ?? existing.code)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, "");
    const isParent = body.isParent !== undefined ? Boolean(body.isParent) : Boolean(existing.is_parent);
    const coaMode: "shared" | "independent" = isParent
      ? "independent"
      : body.coaMode === "independent" || (body.coaMode === undefined && existing.coa_mode === "independent")
      ? "independent"
      : "shared";
    const baseCurrency = String(body.baseCurrency ?? existing.base_currency ?? "NGN")
      .trim()
      .toUpperCase();
    const fiscalYearStartMonth = Math.min(
      12,
      Math.max(1, Number(body.fiscalYearStartMonth ?? existing.fiscal_year_start_month ?? 1) || 1)
    );
    const status = String(body.status ?? existing.status ?? "Active");

    if (isParent) {
      await sql`
        UPDATE accounting_companies
        SET is_parent = FALSE, updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id <> ${id};
      `;
    }

    await sql`
      UPDATE accounting_companies
      SET code = ${code},
          name = ${name},
          legal_name = ${String(body.legalName ?? existing.legal_name ?? "").trim()},
          rc_number = ${String(body.rcNumber ?? existing.rc_number ?? "").trim()},
          tin = ${String(body.tin ?? existing.tin ?? "").trim()},
          base_currency = ${baseCurrency},
          fiscal_year_start_month = ${fiscalYearStartMonth},
          coa_mode = ${coaMode},
          is_parent = ${isParent},
          status = ${status},
          description = ${String(body.description ?? existing.description ?? "").trim()},
          updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
    `;

    let clonedCoaCount = 0;
    if (coaMode === "independent" && body.cloneParentCoa === true && !isParent) {
      const ownCount = await sql`
        SELECT COUNT(*)::int AS cnt FROM accounting_coa
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND company_id = ${id};
      `;
      if (Number(ownCount?.[0]?.cnt || 0) === 0) {
        clonedCoaCount = await cloneCoaBetweenCompanies(
          sql,
          tenantSlug,
          primaryCompany.id,
          id
        );
      }
    }

    await recordAccountingAudit(sql, {
      tenantSlug,
      companyId: id,
      actorName,
      action: `Updated Company ${code} - ${name}`,
      section: "Companies & Subsidiaries",
      entityId: id,
      details: `COA Mode: ${coaMode}, Currency: ${baseCurrency}, Status: ${status}`,
    });

    return NextResponse.json({ success: true, clonedCoaCount });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update company" },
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
    const actorName = url.searchParams.get("actorName") || "Chief Accountant";
    if (!id) {
      return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });
    }

    const found = await sql`
      SELECT * FROM accounting_companies
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
      LIMIT 1;
    `;
    if (found.length === 0) {
      return NextResponse.json({ success: false, error: "Company not found" }, { status: 404 });
    }
    if (found[0].is_parent) {
      return NextResponse.json(
        { success: false, error: "Primary/parent company cannot be deleted." },
        { status: 400 }
      );
    }

    const [jrn, inv, exp] = await Promise.all([
      sql`SELECT COUNT(*)::int AS cnt FROM accounting_journals WHERE LOWER(tenant_slug) = ${tenantSlug} AND company_id = ${id};`,
      sql`SELECT COUNT(*)::int AS cnt FROM accounting_invoices WHERE LOWER(tenant_slug) = ${tenantSlug} AND company_id = ${id};`,
      sql`SELECT COUNT(*)::int AS cnt FROM accounting_expenses WHERE LOWER(tenant_slug) = ${tenantSlug} AND company_id = ${id};`,
    ]);
    const hasActivity =
      Number(jrn?.[0]?.cnt || 0) > 0 ||
      Number(inv?.[0]?.cnt || 0) > 0 ||
      Number(exp?.[0]?.cnt || 0) > 0;

    if (hasActivity) {
      await sql`
        UPDATE accounting_companies
        SET status = 'Archived', updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
      await recordAccountingAudit(sql, {
        tenantSlug,
        companyId: id,
        actorName,
        action: `Archived Subsidiary (${found[0].code} - ${found[0].name})`,
        section: "Companies & Subsidiaries",
        entityId: id,
        details: "Archived instead of deleted because financial records exist",
      });
      return NextResponse.json({ success: true, archived: true });
    }

    await sql`
      DELETE FROM accounting_companies
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
    `;
    await recordAccountingAudit(sql, {
      tenantSlug,
      companyId: id,
      actorName,
      action: `Deleted Subsidiary (${found[0].code} - ${found[0].name})`,
      section: "Companies & Subsidiaries",
      entityId: id,
    });
    return NextResponse.json({ success: true, archived: false });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to delete company" },
      { status: 500 }
    );
  }
}
