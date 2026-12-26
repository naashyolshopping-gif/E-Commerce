/**
 * Next.js 15 Server-Side Public Data Fetchers with explicit revalidation windows & cache tags.
 * Strictly for unauthenticated public storefront resources (never sends auth headers or cookies).
 */
const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  "https://naashyol-backend.onrender.com"
).replace(/\/+$/, "");

async function fetchPublicJson<T>(
  path: string,
  revalidateSeconds: number,
  tags: string[]
): Promise<T | null> {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      next: { revalidate: revalidateSeconds, tags },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function fetchPublicHomepageServer() {
  return fetchPublicJson<{ success: boolean; sections: any[] }>(
    "/api/cms/home-page",
    600,
    ["homepage"]
  );
}

export function fetchPublicCategoriesServer() {
  return fetchPublicJson<any>("/api/categories?activeOnly=true", 1800, ["categories"]);
}

export function fetchPublicProductServer(idOrSlug: string) {
  return fetchPublicJson<any>(
    `/api/products/${encodeURIComponent(idOrSlug)}`,
    300,
    ["products", `product:${idOrSlug}`]
  );
}

export function fetchPublicSettingsServer() {
  return fetchPublicJson<any>("/api/settings", 300, ["settings"]);
}
