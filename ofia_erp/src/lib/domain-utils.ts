export interface ExpectedDnsRecord {
  type: "CNAME" | "A";
  host: string;
  value: string;
}

export interface DomainVerificationResult {
  success: boolean;
  domain: string;
  verified?: boolean;
  status: "PROPAGATED" | "MISCONFIGURED" | "PENDING" | "INVALID_DOMAIN";
  propagated: boolean;
  vercelVerified: boolean;
  vercelMisconfigured: boolean | null;
  expected: ExpectedDnsRecord;
  detected: {
    cname: string[];
    a: string[];
  };
  cnameRecords?: string[];
  ipRecords?: string[];
  message: string;
  suggestedDomain?: string;
  data?: any;
}

const MULTI_PART_TLDS = new Set([
  "com.ng",
  "org.ng",
  "edu.ng",
  "net.ng",
  "gov.ng",
  "name.ng",
  "sch.ng",
  "co.uk",
  "org.uk",
  "com.au",
  "co.za",
  "co.ke",
  "com.gh",
  "co.in",
  "com.br",
]);

const DOMAIN_FORMAT_REGEX =
  /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;

export function cleanDomainInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/:\d+$/, "");
}

export function isValidDomainFormat(domain: string): boolean {
  const clean = cleanDomainInput(domain);
  if (!clean || clean.includes("@")) return false;
  return DOMAIN_FORMAT_REGEX.test(clean);
}

export function isCustomDomain(domain?: string | null): boolean {
  if (!domain) return false;
  const clean = cleanDomainInput(domain);
  if (!clean) return false;

  const rootDomain = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "")
    .toLowerCase()
    .trim()
    .replace(/^erp\./, "")
    .replace(/^admin\./, "");

  if (
    clean.endsWith(".ofia.ng") ||
    clean.endsWith(".ofia.shop") ||
    clean === "ofia.ng" ||
    clean === "ofia.shop" ||
    clean === "localhost" ||
    clean.endsWith(".localhost") ||
    clean === "127.0.0.1" ||
    clean.endsWith(".vercel.app") ||
    clean.endsWith(".onrender.com") ||
    clean.endsWith(".nip.io") ||
    clean.endsWith(".sslip.io") ||
    (rootDomain && (clean === rootDomain || clean.endsWith(`.${rootDomain}`)))
  ) {
    return false;
  }
  return clean.includes(".");
}

export function getExpectedDnsRecord(domain: string): ExpectedDnsRecord {
  const clean = cleanDomainInput(domain);
  const parts = clean.split(".").filter(Boolean);
  const lastTwo = parts.length >= 2 ? parts.slice(-2).join(".") : "";
  const rootPartCount = MULTI_PART_TLDS.has(lastTwo) ? 3 : 2;
  const isSubdomain = parts.length > rootPartCount;

  return {
    type: isSubdomain ? "CNAME" : "A",
    host: isSubdomain ? parts.slice(0, -rootPartCount).join(".") : "@",
    value: isSubdomain ? "cname.vercel-dns.com" : "76.76.21.21",
  };
}
