import { extractSubdomainOrParam } from "./tenant-context";

export interface Signatory {
  id: string;
  name: string;
  title: string;
  signatureUrl: string;
  isDefault?: boolean;
  createdAt: string;
}

function getStorageKey(): string {
  if (typeof window === "undefined") return "ofia_signatories_default";
  const slug = extractSubdomainOrParam() || localStorage.getItem("tenantSlug") || "default";
  return `ofia_signatories_${slug.toLowerCase()}`;
}

export function loadSignatories(): Signatory[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(getStorageKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSignatories(list: Signatory[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(getStorageKey(), JSON.stringify(list));
}

export async function uploadSignatureFile(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("folder", "accounting/signatories");
  if (typeof window !== "undefined") {
    const slug = extractSubdomainOrParam() || localStorage.getItem("tenantSlug") || "";
    if (slug) formData.append("tenantSlug", slug);
  }
  try {
    const res = await fetch("/api/upload", { method: "POST", body: formData });
    if (res.ok) {
      const data = await res.json();
      const url = data.url || data.secure_url || data.data?.url;
      if (url) return url;
    }
  } catch {
    // Fall back to Data URL so saved signatures persist in localStorage when upload endpoint is unavailable
  }
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read signature file"));
    reader.readAsDataURL(file);
  });
}
