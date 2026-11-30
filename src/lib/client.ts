/* eslint-disable @typescript-eslint/no-explicit-any */
export async function api<T = any>(url: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const headers: Record<string, string> = {};
  if (json !== undefined) {
    headers["Content-Type"] = "application/json";
    rest.body = JSON.stringify(json);
  }
  const res = await fetch(url, { ...rest, headers: { ...headers, ...(rest.headers as any) } });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* gövde yok */
  }
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined" && !location.pathname.startsWith("/share/")
      && !["/login", "/register"].includes(location.pathname)) {
      window.location.href = "/login";
    }
    throw new Error(data?.error || "İşlem başarısız oldu.");
  }
  return data as T;
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1).replace(".", ",")} KB`;
  return `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

export function fmtDate(s?: string | null): string {
  if (!s) return "";
  return new Date(s).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" });
}

export function typeLabel(mime: string): string {
  switch (mime) {
    case "image/jpeg": return "JPG görseli";
    case "image/png": return "PNG görseli";
    case "image/webp": return "WEBP görseli";
    case "application/pdf": return "PDF belgesi";
    default: return mime;
  }
}

export const refreshQuota = () => window.dispatchEvent(new Event("quota-refresh"));
