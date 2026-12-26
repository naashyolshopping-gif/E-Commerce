import { useEffect, useState } from "react";
import { categoriesApi } from "./api";
import { resolveCategoryImage } from "@/utils/categoryImages";

export type PosterTitlePosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "middle-left"
  | "center"
  | "middle-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export interface SubcategoryItem {
  name: string;
  slug?: string;
  image: string;
  posterImage?: string;
  posterTitle?: string;
  posterTitlePosition?: PosterTitlePosition;
  icon?: string;
  productCount?: number;
  link?: string;
}

export interface CategoryPoster {
  image: string;
  title: string;
  titlePosition: PosterTitlePosition;
}

export const FALLBACK_SUBCATEGORIES: Record<string, SubcategoryItem[]> = {};

/**
 * Robust category matching: handles variations like
 * 'Electronics' <-> 'Electronics Products'
 * 'Sports' <-> 'Sports & Outdoors' <-> 'Sports Products'
 * 'Beauty' <-> 'Beauty & Personal Care' <-> 'Beauty Products'
 * 'Home & Garden' <-> 'Home' <-> 'Home & Garden Products'
 */
export function matchesCategory(target: string, candidate: string): boolean {
  if (!target || !candidate) return false;
  const t = target.toLowerCase().trim();
  const c = candidate.toLowerCase().trim();
  if (t === c) return true;

  const tClean = t.replace(/products|items|category/gi, "").trim();
  const cClean = c.replace(/products|items|category/gi, "").trim();
  if (tClean && cClean && (tClean === cClean || tClean.includes(cClean) || cClean.includes(tClean))) {
    return true;
  }

  const keyWords = ["electronics", "fashion", "sports", "beauty", "books", "home", "garden"];
  for (const kw of keyWords) {
    if (t.includes(kw) && c.includes(kw)) return true;
  }
  return false;
}

export function getCanonicalCategoryName(name: string): string {
  if (!name) return "Fashion";
  const n = name.toLowerCase();
  if (n.includes("electr")) return "Electronics";
  if (n.includes("fash")) return "Fashion";
  if (n.includes("home") || n.includes("garden")) return "Home & Garden";
  if (n.includes("sport")) return "Sports";
  if (n.includes("beaut")) return "Beauty";
  if (n.includes("book")) return "Books";
  return name;
}

let cachedCatsPromise: Promise<any> | null = null;
let lastCacheTime = 0;
const CACHE_TTL_MS = 20000; // 20s

function getCachedCategories() {
  const now = Date.now();
  if (!cachedCatsPromise || now - lastCacheTime > CACHE_TTL_MS) {
    lastCacheTime = now;
    cachedCatsPromise = categoriesApi.list().catch(() => []);
  }
  return cachedCatsPromise;
}

/**
 * Fetch real subcategories AND parent category promotional poster from the database Category document.
 */
export async function getCategoryDetails(categoryName: string): Promise<{
  subcategories: SubcategoryItem[];
  categoryPoster: CategoryPoster | null;
}> {
  const canonical = getCanonicalCategoryName(categoryName);

  try {
    const liveCategories = await getCachedCategories();
    const categoriesList = Array.isArray(liveCategories) ? liveCategories : [];

    const foundLiveCat = categoriesList.find(
      (c: any) =>
        c.isActive !== false &&
        (matchesCategory(canonical, c.name || "") ||
          matchesCategory(canonical, c.slug || "") ||
          matchesCategory(categoryName, c.name || ""))
    );

    if (!foundLiveCat) {
      return { subcategories: [], categoryPoster: null };
    }

    const categoryPoster: CategoryPoster | null = foundLiveCat.posterImage
      ? {
          image: String(foundLiveCat.posterImage).trim(),
          title: String(foundLiveCat.posterTitle || "").trim(),
          titlePosition: (foundLiveCat.posterTitlePosition || "bottom-left") as PosterTitlePosition,
        }
      : null;

    const activeSubs: SubcategoryItem[] = Array.isArray(foundLiveCat.subCategories)
      ? foundLiveCat.subCategories
          .filter((sc: any) => sc && sc.isActive !== false && sc.name)
          .map((sc: any) => ({
            name: sc.name.trim(),
            slug: sc.slug ? String(sc.slug).trim() : undefined,
            image: resolveCategoryImage(sc.image, sc.name),
            posterImage: sc.posterImage ? String(sc.posterImage).trim() : "",
            posterTitle: sc.posterTitle ? String(sc.posterTitle).trim() : "",
            posterTitlePosition: (sc.posterTitlePosition || "bottom-left") as PosterTitlePosition,
            icon: sc.icon || "📁",
            productCount: sc.productCount || 0,
            link: `/category?category=${encodeURIComponent(
              foundLiveCat.name || canonical
            )}&subcategory=${encodeURIComponent(sc.name.trim())}`,
          }))
      : [];

    return { subcategories: activeSubs, categoryPoster };
  } catch (err) {
    console.error("Failed to resolve category details:", err);
    return { subcategories: [], categoryPoster: null };
  }
}

export async function getCategorySubcategories(categoryName: string): Promise<SubcategoryItem[]> {
  const { subcategories } = await getCategoryDetails(categoryName);
  return subcategories;
}

/**
 * Custom React Hook to load real subcategories and promotional poster for a given category.
 */
export function useCategorySubcategories(categoryName: string) {
  const [subcategories, setSubcategories] = useState<SubcategoryItem[]>([]);
  const [categoryPoster, setCategoryPoster] = useState<CategoryPoster | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    getCategoryDetails(categoryName)
      .then(({ subcategories: items, categoryPoster: poster }) => {
        if (isMounted) {
          setSubcategories(items);
          setCategoryPoster(poster);
        }
      })
      .catch((err) => {
        console.error("useCategorySubcategories error:", err);
      })
      .finally(() => {
        if (isMounted) {
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [categoryName]);

  return { subcategories, categoryPoster, loading };
}
