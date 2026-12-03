import { toast } from "sonner";

export async function shareProduct(
  e: React.MouseEvent | null | undefined,
  product: { id?: string; _id?: string; name?: string; title?: string }
) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }

  const productId = product.id || product._id || "";
  if (!productId) return;

  const title = product.name || product.title || "Product";
  let productUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/products/${productId}`
      : `/products/${productId}`;

  if (typeof window !== "undefined") {
    try {
      const storedUser = localStorage.getItem("user");
      const parsedUser = storedUser ? JSON.parse(storedUser) : null;
      const myRefCode = parsedUser?.referralCode;
      if (myRefCode && !productUrl.includes("pref=")) {
        productUrl += `${productUrl.includes("?") ? "&" : "?"}pref=${encodeURIComponent(myRefCode)}`;
      }
    } catch {}
  }

  if (typeof navigator !== "undefined" && navigator.share) {
    try {
      await navigator.share({
        title,
        text: `Check out ${title} on Nashyol!`,
        url: productUrl,
      });
      toast.success("Shared successfully!", { id: `share-${productId}` });
      return;
    } catch (err: any) {
      if (err.name === "AbortError") return;
    }
  }

  if (typeof navigator !== "undefined" && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(productUrl);
      toast.success("Product link copied to clipboard!", {
        id: `share-${productId}`,
        description: title,
      });
    } catch (_) {
      toast.error("Failed to copy link", { id: `share-err-${productId}` });
    }
  }
}

