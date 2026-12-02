/**
 * Verified 200-OK fallback images for categories & subcategories,
 * plus automatic replacement for known broken Unsplash URLs stored in DB.
 */

const BROKEN_URL_TOKENS = [
  "photo-1517649763962-0c623266010b",
  "photo-1558089687-e5c0c58d7c49",
  "photo-1595428773653-30a35a1c7a1b",
  "photo-1631214524020-7e18db7f0796",
  "photo-1585790050230-5dd28404f8f3",
  "photo-1624222247344-550fb60583f2",
  "photo-1631730486572-226d1f595b97",
  "photo-1542272454315-7ad9f9f0d7b5",
  "photo-1601924357840-3e95f3cf2064",
  "photo-1589739900243-c63304f77f34",
  "photo-1590156206916-ab87dc6b5ea0",
];

const DEFAULT_STORE_IMAGE =
  "https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=600";

const KEYWORD_IMAGES: Array<[string[], string]> = [
  [["smart home", "smarthome", "alexa", "iot"], "https://images.unsplash.com/photo-1558002038-1055907df827?w=400"],
  [["smartphone", "phone", "mobile"], "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=400"],
  [["laptop", "computer", "pc"], "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=400"],
  [["headphone", "audio", "earbud"], "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400"],
  [["camera", "photo", "webcam"], "https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?w=400"],
  [["gaming", "console", "game"], "https://images.unsplash.com/photo-1542751371-adc38448a05e?w=600"],
  [["tablet", "ipad"], "https://images.unsplash.com/photo-1561154464-82e9adf32764?w=400"],
  [["tv", "television", "video", "monitor"], "https://images.unsplash.com/photo-1593784991095-a205069470b6?w=400"],
  [["speaker"], "https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=400"],
  [["watch", "smartwatch"], "https://images.unsplash.com/photo-1579586337278-3befd40fd17a?w=400"],
  [["electronic", "tech", "gadget"], "https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=600"],
  [["sport", "outdoor", "fitness", "gym"], "https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=600"],
  [["beauty", "personal care", "makeup", "cosmetic", "skincare", "eye"], "https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=600"],
  [["perfume", "fragrance"], "https://images.unsplash.com/photo-1541643600914-78b084683601?w=400"],
  [["fashion", "trend", "apparel", "cloth", "wear"], "https://images.unsplash.com/photo-1445205170230-053b83016050?w=600"],
  [["home", "garden", "furniture", "decor", "storage"], "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=600"],
  [["book", "media", "novel", "reading"], "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=600"],
  [["shoe", "footwear", "sneaker"], "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=400"],
  [["bag", "luggage"], "https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=400"],
  [["dress", "kurta", "ethnic"], "https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=400"],
  [["jean", "trouser", "pant"], "https://images.unsplash.com/photo-1542272604-787c3835535d?w=400"],
];

export function isKnownBrokenImageUrl(url?: string | null): boolean {
  if (!url || typeof url !== "string") return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  return BROKEN_URL_TOKENS.some((token) => trimmed.includes(token));
}

export function getCategoryFallbackImage(name?: string | null): string {
  const lower = String(name || "").toLowerCase().trim();
  if (lower) {
    for (const [keywords, img] of KEYWORD_IMAGES) {
      if (keywords.some((kw) => lower.includes(kw))) {
        return img;
      }
    }
  }
  return DEFAULT_STORE_IMAGE;
}

export function resolveCategoryImage(src?: string | null, name?: string | null): string {
  if (!isKnownBrokenImageUrl(src)) {
    return String(src).trim();
  }
  return getCategoryFallbackImage(name);
}
