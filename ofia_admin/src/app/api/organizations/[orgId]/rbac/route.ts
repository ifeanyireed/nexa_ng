import { NextResponse } from "next/server";
import { MASTER_CONNECTION_STRING, getTenantSql } from "@/lib/tenant-db-resolver";
import { neon } from "@neondatabase/serverless";

export const dynamic = "force-dynamic";

let socialColEnsured = false;

const rawUserUrl =
  process.env.USER_SERVICE_URL ||
  process.env.NEXT_PUBLIC_USERS_API ||
  process.env.NEXT_PUBLIC_USER_SERVICE_URL ||
  "";
const cleanUserUrl = rawUserUrl.replace(/\/+$/, "");
const USER_BASE = cleanUserUrl ? (cleanUserUrl.endsWith("/api/v1") ? cleanUserUrl : `${cleanUserUrl}/api/v1`) : "";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ orgId?: string }> | { orgId?: string } }
) {
  const resolvedParams = await params;
  const rawOrg = (resolvedParams?.orgId || "").trim();

  if (!rawOrg) {
    return NextResponse.json(
      { success: false, error: "tenant parameter is required for multi-tenant isolation" },
      { status: 400 }
    );
  }

  const cleanOrg = rawOrg.toLowerCase();

  // 1. Direct authoritative lookup from PostgreSQL (platform_tenants + TenantRolePermission)
  if (MASTER_CONNECTION_STRING) {
    try {
      const masterSql = neon(MASTER_CONNECTION_STRING);
      if (!socialColEnsured) {
        try {
          await masterSql`ALTER TABLE platform_tenants ADD COLUMN IF NOT EXISTS social_sub_modules JSONB DEFAULT '{}'::jsonb;`;
          await masterSql`ALTER TABLE platform_tenants ADD COLUMN IF NOT EXISTS voice_sub_modules JSONB DEFAULT '{}'::jsonb;`;
          await masterSql`ALTER TABLE platform_tenants ADD COLUMN IF NOT EXISTS aec_sub_modules JSONB DEFAULT '{}'::jsonb;`;
          socialColEnsured = true;
        } catch {}
      }
      const [tenant] = await masterSql`
        SELECT id, slug, database_url, erp_modules, shop_sub_modules, mobility_sub_modules, social_sub_modules, voice_sub_modules, aec_sub_modules
        FROM platform_tenants
        WHERE LOWER(slug) = ${cleanOrg}
           OR REPLACE(LOWER(slug), '-', '') = REPLACE(${cleanOrg}, '-', '')
        LIMIT 1;
      `;

      if (tenant) {
        const matrix: Record<string, Record<string, boolean>> = {
          admin: {},
          tenant_provision: {},
        };

        // Query TenantRolePermission from tenant's dedicated DB
        try {
          const dedicatedSql = await getTenantSql(cleanOrg);
          const perms = await dedicatedSql`
            SELECT role, "moduleKey", "isEnabled"
            FROM "TenantRolePermission"
            WHERE LOWER("tenantId") = ${cleanOrg}
               OR "tenantId" = ${tenant.id || ""};
          `;

          if (Array.isArray(perms) && perms.length > 0) {
            for (const p of perms) {
              if (!matrix[p.role]) matrix[p.role] = {};
              matrix[p.role][p.moduleKey] = p.isEnabled;
            }
          }
        } catch (permErr: any) {
          console.warn(`[RBAC API] Dedicated DB permissions query note for '${cleanOrg}':`, permErr.message);
        }

        // Strict enforcement: platform_tenants.erp_modules is the master ground truth!
        const erpModules = tenant.erp_modules || {};
        for (const [key, isEnabled] of Object.entries(erpModules)) {
          if (isEnabled === false) {
            if (!matrix.admin) matrix.admin = {};
            if (!matrix.tenant_provision) matrix.tenant_provision = {};
            matrix.admin[key] = false;
            matrix.tenant_provision[key] = false;

            if (key === "users") {
              matrix.admin.employee = false;
              matrix.admin.manager = false;
              matrix.admin.md = false;
              matrix.tenant_provision.employee = false;
              matrix.tenant_provision.manager = false;
              matrix.tenant_provision.md = false;

              for (const rKey of Object.keys(matrix)) {
                matrix[rKey].users = false;
                matrix[rKey].employee = false;
                matrix[rKey].manager = false;
                matrix[rKey].md = false;
              }
            }
            if (key === "strategy") {
              for (const rKey of Object.keys(matrix)) {
                matrix[rKey].strategy = false;
              }
            }
            if (key === "social") {
              for (const rKey of Object.keys(matrix)) {
                matrix[rKey].social = false;
                for (const mKey of Object.keys(matrix[rKey])) {
                  if (mKey.startsWith("social_")) {
                    matrix[rKey][mKey] = false;
                  }
                }
              }
            }
            if (key === "ai") {
              for (const rKey of Object.keys(matrix)) {
                matrix[rKey].ai = false;
                for (const mKey of Object.keys(matrix[rKey])) {
                  if (mKey.startsWith("voice_")) {
                    matrix[rKey][mKey] = false;
                  }
                }
              }
            }
          } else if (isEnabled === true) {
            if (!matrix.admin) matrix.admin = {};
            if (!matrix.tenant_provision) matrix.tenant_provision = {};
            matrix.admin[key] = true;
            matrix.tenant_provision[key] = true;

            if (key === "workforce") {
              if (!matrix.hr) matrix.hr = {};
              if (!matrix.md) matrix.md = {};
              matrix.hr.workforce = true;
              matrix.md.workforce = true;
            }
            if (key === "strategy") {
              if (!matrix.general_manager) matrix.general_manager = {};
              if (!matrix.md) matrix.md = {};
              if (!matrix.manager) matrix.manager = {};
              if (!matrix.hr) matrix.hr = {};
              if (!matrix.employee) matrix.employee = {};
              matrix.general_manager.strategy = true;
              matrix.md.strategy = true;
              matrix.manager.strategy = true;
              matrix.hr.strategy = true;
              matrix.employee.strategy = true;
            }
            if (key === "social") {
              for (const roleKey of ["marketer", "md", "general_manager", "manager"]) {
                if (!matrix[roleKey]) matrix[roleKey] = {};
                matrix[roleKey].social = true;
              }
            }
            if (key === "ai") {
              for (const roleKey of ["marketer", "md", "general_manager", "manager"]) {
                if (!matrix[roleKey]) matrix[roleKey] = {};
                matrix[roleKey].ai = true;
              }
            }
          }
        }

        // Apply social_sub_modules ground truth when social module is enabled
        const socialSubModules = tenant.social_sub_modules;
        if (erpModules.social === true && socialSubModules && typeof socialSubModules === "object") {
          for (const [subKey, subVal] of Object.entries(socialSubModules as Record<string, boolean>)) {
            const subEnabled = Boolean(subVal);
            for (const roleKey of ["admin", "tenant_provision", "marketer", "md", "general_manager", "manager"]) {
              if (!matrix[roleKey]) matrix[roleKey] = {};
              matrix[roleKey][subKey] = subEnabled;
            }
          }
          if (!matrix.sales_closer) matrix.sales_closer = {};
          matrix.sales_closer.social_inbox = Boolean(socialSubModules.social_inbox);
          if (!matrix.employee) matrix.employee = {};
          matrix.employee.social_advocacy = Boolean(socialSubModules.social_advocacy);
          if (!matrix.accountant) matrix.accountant = {};
          matrix.accountant.social_roi_accounting = Boolean(socialSubModules.social_roi_accounting);
          if (!matrix.dispatcher) matrix.dispatcher = {};
          matrix.dispatcher.social_listening = Boolean(socialSubModules.social_listening);
        } else if (erpModules.social === false && socialSubModules && typeof socialSubModules === "object") {
          for (const subKey of Object.keys(socialSubModules as Record<string, boolean>)) {
            for (const rKey of Object.keys(matrix)) {
              matrix[rKey][subKey] = false;
            }
          }
        }

        // Apply voice_sub_modules ground truth when ai (Voice AI) module is enabled
        const voiceSubModules = tenant.voice_sub_modules;
        if (erpModules.ai === true && voiceSubModules && typeof voiceSubModules === "object") {
          for (const [subKey, subVal] of Object.entries(voiceSubModules as Record<string, boolean>)) {
            const subEnabled = Boolean(subVal);
            for (const roleKey of ["admin", "tenant_provision", "marketer", "md", "general_manager", "manager"]) {
              if (!matrix[roleKey]) matrix[roleKey] = {};
              matrix[roleKey][subKey] = subEnabled;
            }
          }
          if (!matrix.sales_closer) matrix.sales_closer = {};
          matrix.sales_closer.voice_calls = Boolean(voiceSubModules.voice_calls);
          if (!matrix.dispatcher) matrix.dispatcher = {};
          matrix.dispatcher.voice_calls = Boolean(voiceSubModules.voice_calls);
          if (!matrix.accountant) matrix.accountant = {};
          matrix.accountant.voice_analytics = Boolean(voiceSubModules.voice_analytics);
        } else if (erpModules.ai === false && voiceSubModules && typeof voiceSubModules === "object") {
          for (const subKey of Object.keys(voiceSubModules as Record<string, boolean>)) {
            for (const rKey of Object.keys(matrix)) {
              matrix[rKey][subKey] = false;
            }
          }
        }

        // Apply aec_sub_modules ground truth when aec module is enabled
        const aecSubModules = tenant.aec_sub_modules;
        if (erpModules.aec === true && aecSubModules && typeof aecSubModules === "object") {
          for (const [subKey, subVal] of Object.entries(aecSubModules as Record<string, boolean>)) {
            const subEnabled = Boolean(subVal);
            for (const roleKey of ["admin", "tenant_provision", "md", "general_manager", "manager"]) {
              if (!matrix[roleKey]) matrix[roleKey] = {};
              matrix[roleKey][subKey] = subEnabled;
            }
          }
          if (!matrix.employee) matrix.employee = {};
          matrix.employee.aec_utilization = Boolean(aecSubModules.aec_utilization);
          if (!matrix.accountant) matrix.accountant = {};
          matrix.accountant.aec_fees = Boolean(aecSubModules.aec_fees);
          matrix.accountant.aec_utilization = Boolean(aecSubModules.aec_utilization);
          matrix.accountant.aec_consultants = Boolean(aecSubModules.aec_consultants);
          if (!matrix.marketer) matrix.marketer = {};
          matrix.marketer.aec_projects = Boolean(aecSubModules.aec_projects);
        } else if (erpModules.aec === false && aecSubModules && typeof aecSubModules === "object") {
          for (const subKey of Object.keys(aecSubModules as Record<string, boolean>)) {
            for (const rKey of Object.keys(matrix)) {
              matrix[rKey][subKey] = false;
            }
          }
        }

        return NextResponse.json({
          tenant_id: cleanOrg,
          matrix,
        });
      }
    } catch (dbErr: any) {
      console.warn(`[RBAC API] PostgreSQL direct lookup note for '${cleanOrg}':`, dbErr.message);
    }
  }

  // 2. Microservice fallback if USER_BASE is configured
  if (USER_BASE) {
    try {
      const res = await fetch(`${USER_BASE}/organizations/${encodeURIComponent(cleanOrg)}/rbac`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          ...(request.headers.get("authorization") ? { authorization: request.headers.get("authorization")! } : {}),
          "x-tenant-slug": cleanOrg,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });

      const data = await res.json().catch(() => null);
      if (data && data.matrix) {
        return NextResponse.json(data, { status: res.status });
      }
    } catch (err: any) {
      console.warn(`[RBAC API] Microservice fallback note for '${cleanOrg}':`, err.message);
    }
  }

  return NextResponse.json(
    { tenant_id: cleanOrg, matrix: {} },
    { status: 200 }
  );
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ orgId?: string }> | { orgId?: string } }
) {
  const resolvedParams = await params;
  const rawOrg = (resolvedParams?.orgId || "").trim();

  if (!rawOrg) {
    return NextResponse.json(
      { success: false, error: "tenant parameter is required for multi-tenant isolation" },
      { status: 400 }
    );
  }

  const cleanOrg = rawOrg.toLowerCase();

  try {
    const rawBody = await request.text();
    let body: any = {};
    try {
      body = JSON.parse(rawBody);
    } catch {}

    const matrix = body.matrix || body;

    // Direct persistence to dedicated database
    try {
      const dedicatedSql = await getTenantSql(cleanOrg);
      const records: Array<{ id: string; tenantId: string; role: string; moduleKey: string; isEnabled: boolean }> = [];

      for (const [role, modules] of Object.entries(matrix || {})) {
        if (typeof modules === "object" && modules !== null) {
          for (const [modKey, isEnabled] of Object.entries(modules as Record<string, boolean>)) {
            records.push({
              id: `${cleanOrg}_${role}_${modKey}`,
              tenantId: cleanOrg,
              role,
              moduleKey: modKey,
              isEnabled: Boolean(isEnabled),
            });
          }
        }
      }

      if (records.length > 0) {
        const jsonStr = JSON.stringify(records);
        await dedicatedSql`
          INSERT INTO "TenantRolePermission" (
            id, "tenantId", role, "moduleKey", "isEnabled", "createdAt", "updatedAt"
          )
          SELECT 
            x.id,
            x."tenantId",
            x.role,
            x."moduleKey",
            x."isEnabled",
            NOW(),
            NOW()
          FROM json_to_recordset(${jsonStr}::json) AS x(
            id VARCHAR(191),
            "tenantId" VARCHAR(191),
            role VARCHAR(50),
            "moduleKey" VARCHAR(100),
            "isEnabled" BOOLEAN
          )
          ON CONFLICT ("tenantId", role, "moduleKey")
          DO UPDATE SET
            "isEnabled" = EXCLUDED."isEnabled",
            "updatedAt" = NOW();
        `;
      }
    } catch (saveErr: any) {
      console.warn(`[RBAC API] Dedicated DB write note for '${cleanOrg}':`, saveErr.message);
    }

    // Secondary non-blocking microservice sync
    if (USER_BASE) {
      fetch(`${USER_BASE}/organizations/${encodeURIComponent(cleanOrg)}/rbac`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(request.headers.get("authorization") ? { authorization: request.headers.get("authorization")! } : {}),
          "x-tenant-slug": cleanOrg,
        },
        body: rawBody,
        signal: AbortSignal.timeout(5000),
      }).catch(() => null);
    }

    return NextResponse.json({
      success: true,
      message: "Tenant RBAC matrix saved",
      tenant_id: cleanOrg,
      matrix,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: "Error saving RBAC: " + err.message },
      { status: 500 }
    );
  }
}
