import { NextResponse } from "next/server";
import { Resolver } from "dns/promises";
import {
  cleanDomainInput,
  getExpectedDnsRecord,
  isValidDomainFormat,
} from "@/lib/domain-utils";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawDomain = searchParams.get("domain");

  if (!rawDomain) {
    return NextResponse.json({ error: "Domain parameter is required" }, { status: 400 });
  }

  const domain = cleanDomainInput(rawDomain);

  // Check for email typos
  if (domain.includes("@")) {
    const suggested = domain.replace(/@/g, ".");
    return NextResponse.json({
      success: false,
      domain,
      suggestedDomain: suggested,
      verified: false,
      propagated: false,
      vercelVerified: false,
      vercelMisconfigured: null,
      status: "INVALID_DOMAIN",
      expected: getExpectedDnsRecord(suggested),
      detected: { cname: [], a: [] },
      message: `Invalid domain format ('@' found). Did you mean '${suggested}'?`,
      cnameRecords: [],
      ipRecords: [],
    });
  }

  if (!isValidDomainFormat(domain)) {
    return NextResponse.json({
      success: false,
      domain,
      verified: false,
      propagated: false,
      vercelVerified: false,
      vercelMisconfigured: null,
      status: "INVALID_DOMAIN",
      expected: getExpectedDnsRecord(domain),
      detected: { cname: [], a: [] },
      message: "Invalid hostname format. Enter a valid domain such as portal.yourbrand.com or yourbrand.com.",
      cnameRecords: [],
      ipRecords: [],
    });
  }

  const expected = getExpectedDnsRecord(domain);

  try {
    // 1. Resolve DNS via public upstream DNS servers to bypass local cache
    const resolver = new Resolver();
    try {
      resolver.setServers(["8.8.8.8", "1.1.1.1"]);
    } catch {
      // Fallback to system resolver
    }

    const [cnameResult, aResult] = await Promise.allSettled([
      resolver.resolveCname(domain),
      resolver.resolve4(domain),
    ]);

    const cnameRecords =
      cnameResult.status === "fulfilled"
        ? cnameResult.value.map((r) => r.toLowerCase().replace(/\.$/, ""))
        : [];
    const aRecords = aResult.status === "fulfilled" ? aResult.value : [];

    const isCnameMatch = cnameRecords.some(
      (c) =>
        c === "cname.vercel-dns.com" ||
        c.endsWith(".vercel-dns.com") ||
        c === "cname.ofia.ng" ||
        c.endsWith(".ofia.ng")
    );

    const isAMatch = aRecords.some(
      (ip) => ip === "76.76.21.21" || ip === "76.223.126.88"
    );

    // 2. Check Vercel edge verification if environment token configured
    const VERCEL_TOKEN = process.env.VERCEL_API_TOKEN;
    const targetProjectId =
      process.env.VERCEL_ERP_PROJECT_ID || process.env.VERCEL_PROJECT_ID;
    const VERCEL_TEAM_ID = process.env.VERCEL_TEAM_ID;

    let vercelVerified = false;
    let vercelMisconfigured: boolean | null = null;

    if (VERCEL_TOKEN && targetProjectId) {
      try {
        let domainUrl = `https://api.vercel.com/v9/projects/${targetProjectId}/domains/${domain}`;
        let configUrl = `https://api.vercel.com/v6/domains/${domain}/config`;
        if (VERCEL_TEAM_ID) {
          domainUrl += `?teamId=${VERCEL_TEAM_ID}`;
          configUrl += `?teamId=${VERCEL_TEAM_ID}`;
        }

        const [domRes, cfgRes] = await Promise.allSettled([
          fetch(domainUrl, { headers: { Authorization: `Bearer ${VERCEL_TOKEN}` }, cache: "no-store" }),
          fetch(configUrl, { headers: { Authorization: `Bearer ${VERCEL_TOKEN}` }, cache: "no-store" }),
        ]);

        if (domRes.status === "fulfilled" && domRes.value.ok) {
          const vData = await domRes.value.json();
          if (vData?.verified) vercelVerified = true;
        }
        if (cfgRes.status === "fulfilled" && cfgRes.value.ok) {
          const cData = await cfgRes.value.json();
          if (typeof cData?.misconfigured === "boolean") vercelMisconfigured = cData.misconfigured;
        }
      } catch {}
    }

    const isVerified =
      isCnameMatch || isAMatch || (vercelVerified && vercelMisconfigured === false);
    const hasAnyRecords = cnameRecords.length > 0 || aRecords.length > 0;

    let status: "PROPAGATED" | "MISCONFIGURED" | "PENDING" = "PENDING";
    let message = "";

    if (isVerified) {
      status = "PROPAGATED";
      message = isCnameMatch
        ? `DNS verified! CNAME correctly points to ${cnameRecords.join(", ")}.`
        : isAMatch
        ? `DNS verified! A record correctly points to ${aRecords.join(", ")}.`
        : "Domain is verified and active on edge.";
    } else if (hasAnyRecords) {
      status = "MISCONFIGURED";
      const found = [
        cnameRecords.length ? `CNAME: ${cnameRecords.join(", ")}` : "",
        aRecords.length ? `A: ${aRecords.join(", ")}` : "",
      ]
        .filter(Boolean)
        .join(" | ");
      message = `DNS resolves (${found}), but does not point to ${expected.value} yet. (Note: If using Cloudflare proxy, set SSL to Full/Strict or switch to DNS-only gray cloud).`;
    } else {
      status = "PENDING";
      message = `No active ${expected.type} record detected for ${domain}. Add ${expected.type} (${expected.host} → ${expected.value}) at your DNS provider.`;
    }

    return NextResponse.json({
      success: true,
      domain,
      verified: isVerified,
      propagated: isVerified,
      status,
      expected,
      detected: {
        cname: cnameRecords,
        a: aRecords,
      },
      cnameRecords,
      ipRecords: aRecords,
      vercelVerified,
      vercelMisconfigured,
      message,
    });
  } catch (err: any) {
    return NextResponse.json({
      success: false,
      domain,
      verified: false,
      propagated: false,
      vercelVerified: false,
      vercelMisconfigured: null,
      status: "PENDING",
      expected,
      detected: { cname: [], a: [] },
      message: "DNS lookup failed: " + err.message,
      cnameRecords: [],
      ipRecords: [],
    });
  }
}
