import { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { categoriesAPI, uploadAPI } from "../services/api";
import {
  X, Plus, Upload, Trash2, Layers, Sparkles, RefreshCw,
  ArrowUp, ArrowDown,
} from "lucide-react";

const buildCombinationKey = (attrs = []) => {
  if (!Array.isArray(attrs) || attrs.length === 0) return "";
  return attrs
    .filter((a) => a && a.name && a.value)
    .map((a) => `${String(a.name).trim().toLowerCase()}:${String(a.value).trim().toLowerCase()}`)
    .sort()
    .join("|");
};

const buildVariantIdSignature = (attrs = []) => {
  if (!Array.isArray(attrs) || attrs.length === 0) return "";
  if (!attrs.every((a) => a && a._attrId && a._valId)) return "";
  return attrs
    .map((a) => `${a._attrId}:${a._valId}`)
    .sort()
    .join("|");
};

const cartesianHelper = (arrays) => {
  if (!arrays.length) return [];
  return arrays.reduce(
    (acc, curr) => {
      const next = [];
      acc.forEach((a) => curr.forEach((c) => next.push([...a, c])));
      return next;
    },
    [[]]
  );
};

const getColorAttr = (v) =>
  (v?.attributes || []).find((a) => ["color", "colour", "shade"].includes((a.name || "").toLowerCase()));

export default function VendorAddProductModal({
  vendorName,
  categories = [],
  warehouses = [],
  saving = false,
  onClose,
  onSubmit,
}) {
  const [form, setForm] = useState({
    name: "",
    sku: "",
    category: "",
    subCategory: "",
    warehouse: warehouses[0]?.name || "",
    purchasePrice: "",
    stock: "",
    paidAmount: "",
    paymentMethod: "Bank Transfer",
    description: "",
    notes: "",
  });

  // Dynamic Variant Builder State (Variant creation & Vendor Purchase Price only — no UI Display controls)
  const [productAttributes, setProductAttributes] = useState([]);
  const [productVariants, setProductVariants] = useState([]);
  const [suggestedCategoryAttrs, setSuggestedCategoryAttrs] = useState([]);
  const [newAttrValueInput, setNewAttrValueInput] = useState({});
  const [variantSearch, setVariantSearch] = useState("");
  const [selectedColorFilter, setSelectedColorFilter] = useState("all");

  // Bulk Apply Controls (ONLY Vendor Purchase Price, Stock, Images)
  const [bulkVendorPrice, setBulkVendorPrice] = useState("");
  const [bulkStock, setBulkStock] = useState("");
  const [bulkImageUrl, setBulkImageUrl] = useState("");
  const [variantUploadingIdx, setVariantUploadingIdx] = useState(null);

  // Product Standard Images State
  const [images, setImages] = useState([]);
  const [imageLinkInput, setImageLinkInput] = useState("");
  const [uploadingStdImg, setUploadingStdImg] = useState(false);

  const selectedCatObj = categories.find(
    (c) => c.name === form.category || c._id === form.category
  );
  const subCategories = (selectedCatObj?.subCategories || []).filter(
    (sc) => sc.isActive !== false && sc.status !== "disabled" && sc.status !== "inactive"
  );

  useEffect(() => {
    if (!form.category) {
      return;
    }
    let cancelled = false;
    const catIdOrName = selectedCatObj?._id || form.category;
    categoriesAPI
      .getAttributes(catIdOrName)
      .then((res) => {
        if (!cancelled) {
          const raw = Array.isArray(res) ? res : res?.data || [];
          setSuggestedCategoryAttrs(raw);
        }
      })
      .catch(() => {
        if (!cancelled) setSuggestedCategoryAttrs([]);
      });
    return () => {
      cancelled = true;
    };
  }, [form.category, selectedCatObj?._id]);

  const distinctColors = useMemo(() => {
    const set = new Set();
    productVariants.forEach((v) => {
      const c = getColorAttr(v);
      if (c && c.value) set.add(c.value);
    });
    return Array.from(set);
  }, [productVariants]);

  const setField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  // ── Attribute Builder Handlers ──
  const addAttribute = (initialName = "", initialValues = []) => {
    setProductAttributes((prev) => {
      const idx = prev.length;
      const normValues = (Array.isArray(initialValues) ? initialValues : []).map((v, vIdx) => {
        const valStr = typeof v === "object" ? String(v.value || v.label || "") : String(v);
        return {
          id: `val-${idx}-${vIdx}`,
          value: valStr,
          label: valStr,
          isActive: true,
          displayOrder: vIdx,
        };
      });
      return [
        ...prev,
        {
          id: `attr-${Date.now()}-${idx}`,
          name: initialName,
          label: initialName,
          displayType: "button",
          displayOrder: idx,
          required: true,
          controlsGallery: false,
          isFilterable: true,
          isVariant: true,
          values: normValues,
        },
      ];
    });
  };

  const updateAttributeField = (aIdx, field, val) => {
    const targetAttr = productAttributes[aIdx];
    const attrId = targetAttr?.id || "";
    const oldName = String(targetAttr?.name || "").trim();

    setProductAttributes((prev) =>
      prev.map((a, i) =>
        i === aIdx ? { ...a, [field]: val, ...(field === "name" ? { label: val } : {}) } : a
      )
    );

    if (field === "name" && targetAttr) {
      setProductVariants((prevVars) =>
        prevVars.map((v) => {
          if (!Array.isArray(v.attributes) || v.attributes.length === 0) return v;
          let changed = false;
          const nextAttrs = v.attributes.map((a) => {
            const matchById = attrId && a._attrId === attrId;
            const matchByName = !a._attrId && oldName && String(a.name || "").trim().toLowerCase() === oldName.toLowerCase();
            if (matchById || matchByName) {
              changed = true;
              return { ...a, name: val, _attrId: attrId || a._attrId || "" };
            }
            return a;
          });
          if (!changed) return v;
          return { ...v, attributes: nextAttrs, combinationKey: buildCombinationKey(nextAttrs) };
        })
      );
    }
  };

  const removeAttribute = (aIdx) => {
    setProductAttributes((prev) => prev.filter((_, i) => i !== aIdx));
  };

  const moveAttribute = (aIdx, dir) => {
    setProductAttributes((prev) => {
      const target = aIdx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(aIdx, 1);
      copy.splice(target, 0, item);
      return copy.map((a, i) => ({ ...a, displayOrder: i }));
    });
  };

  const addAttributeValue = (aIdx, rawVal) => {
    const parts = String(rawVal || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    setProductAttributes((prev) =>
      prev.map((a, i) => {
        if (i !== aIdx) return a;
        const existingLower = new Set((a.values || []).map((v) => String(v.value || "").toLowerCase()));
        const nextVals = [...(a.values || [])];
        parts.forEach((p) => {
          if (!existingLower.has(p.toLowerCase())) {
            existingLower.add(p.toLowerCase());
            nextVals.push({
              id: `val-${aIdx}-${Date.now()}-${nextVals.length}`,
              value: p,
              label: p,
              isActive: true,
              displayOrder: nextVals.length,
            });
          }
        });
        return { ...a, values: nextVals };
      })
    );
    setNewAttrValueInput((prev) => ({ ...prev, [aIdx]: "" }));
  };

  const updateAttributeValue = (aIdx, vIdx, val) => {
    const targetAttr = productAttributes[aIdx];
    const targetVal = targetAttr?.values?.[vIdx];
    const attrId = targetAttr?.id || "";
    const valId = targetVal?.id || "";
    const attrName = String(targetAttr?.name || "").trim();
    const oldValStr = String(targetVal?.value || "").trim();

    setProductAttributes((prev) =>
      prev.map((a, i) => {
        if (i !== aIdx) return a;
        const nextVals = (a.values || []).map((v, j) =>
          j === vIdx ? { ...v, value: val, label: val } : v
        );
        return { ...a, values: nextVals };
      })
    );

    if (targetAttr) {
      setProductVariants((prevVars) =>
        prevVars.map((v) => {
          if (!Array.isArray(v.attributes) || v.attributes.length === 0) return v;
          let changed = false;
          const nextAttrs = v.attributes.map((a) => {
            const matchById = attrId && valId && a._attrId === attrId && a._valId === valId;
            const matchByNameAndVal =
              !a._valId &&
              attrName &&
              String(a.name || "").trim().toLowerCase() === attrName.toLowerCase() &&
              oldValStr &&
              String(a.value || "").trim().toLowerCase() === oldValStr.toLowerCase();
            if (matchById || matchByNameAndVal) {
              changed = true;
              return { ...a, value: val, _attrId: attrId || a._attrId || "", _valId: valId || a._valId || "" };
            }
            return a;
          });
          if (!changed) return v;
          return { ...v, attributes: nextAttrs, combinationKey: buildCombinationKey(nextAttrs) };
        })
      );
    }
  };

  const removeAttributeValue = (aIdx, vIdx) => {
    const targetAttr = productAttributes[aIdx];
    const targetVal = targetAttr?.values?.[vIdx];
    const attrId = targetAttr?.id || "";
    const valId = targetVal?.id || "";
    const attrName = String(targetAttr?.name || "").trim();
    const valStr = String(targetVal?.value || "").trim();

    setProductAttributes((prev) =>
      prev.map((a, i) => (i === aIdx ? { ...a, values: (a.values || []).filter((_, j) => j !== vIdx) } : a))
    );

    if (attrName && (valId || valStr)) {
      setProductVariants((prevVars) =>
        prevVars.filter(
          (v) =>
            !(v.attributes || []).some(
              (a) =>
                (attrId && valId && a._attrId === attrId && a._valId === valId) ||
                (String(a.name || "").trim().toLowerCase() === attrName.toLowerCase() &&
                  valStr &&
                  String(a.value || "").trim().toLowerCase() === valStr.toLowerCase())
            )
        )
      );
    }
  };

  // ── Combination Generator ──
  const generateCombinations = () => {
    const activeVariantAttrs = productAttributes.filter(
      (a) => a.name.trim() && Array.isArray(a.values) && a.values.length > 0 && a.isVariant !== false
    );
    if (activeVariantAttrs.length === 0) {
      toast.error("Add at least one attribute with values first");
      return;
    }

    const totalCount = activeVariantAttrs.reduce((acc, a) => acc * a.values.length, 1);
    if (totalCount > 150) {
      toast.error(`Too many combinations (${totalCount}). Maximum allowed is 150.`);
      return;
    }

    const attrLists = activeVariantAttrs
      .map((a) =>
        a.values
          .map((val) => ({
            name: a.name.trim(),
            value: typeof val === "object" ? String(val.value || val.label || "").trim() : String(val || "").trim(),
            _attrId: a.id || "",
            _valId: typeof val === "object" ? val.id || "" : "",
          }))
          .filter((item) => item.value)
      )
      .filter((list) => list.length > 0);

    if (attrLists.length === 0) {
      toast.error("Enter at least one non-empty value for your variant attributes");
      return;
    }

    const rawCombinations = cartesianHelper(attrLists);
    const existingByIdSig = new Map();
    const existingMap = new Map();
    productVariants.forEach((v) => {
      const idSig = buildVariantIdSignature(v.attributes);
      if (idSig) existingByIdSig.set(idSig, v);
      const key = buildCombinationKey(v.attributes) || v.combinationKey;
      if (key) existingMap.set(key, v);
    });

    const baseSkuClean =
      (form.sku || form.name || "SKU")
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, "")
        .slice(0, 16) || "PROD";

    const buildAttrSkuToken = (rawVal) => {
      const words = String(rawVal || "")
        .toUpperCase()
        .replace(/[^A-Z0-9\s]/g, " ")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      if (words.length === 0) return "";
      if (words.length === 1) return words[0].slice(0, 6);
      return words.map((w) => w.slice(0, 3)).join("").slice(0, 8);
    };

    const usedSkusLower = new Set();
    const claimUniqueSku = (candidate) => {
      const base = String(candidate || `${baseSkuClean}-VAR`).trim();
      let finalSku = base;
      let n = 2;
      while (usedSkusLower.has(finalSku.toLowerCase())) {
        finalSku = `${base}-${n}`;
        n += 1;
      }
      usedSkusLower.add(finalSku.toLowerCase());
      return finalSku;
    };

    rawCombinations.forEach((combAttrs) => {
      const idSig = buildVariantIdSignature(combAttrs);
      const key = buildCombinationKey(combAttrs);
      const existing = (idSig && existingByIdSig.get(idSig)) || existingMap.get(key);
      if (existing?.sku && !usedSkusLower.has(existing.sku.trim().toLowerCase())) {
        usedSkusLower.add(existing.sku.trim().toLowerCase());
      }
    });

    const claimedExistingSkus = new Set();
    const generated = rawCombinations.map((combAttrs, idx) => {
      const idSig = buildVariantIdSignature(combAttrs);
      const key = buildCombinationKey(combAttrs);
      const existing = (idSig && existingByIdSig.get(idSig)) || existingMap.get(key);
      if (existing) {
        let keptSku = String(existing.sku || "").trim();
        if (!keptSku || claimedExistingSkus.has(keptSku.toLowerCase())) {
          const suffix = combAttrs.map((a) => buildAttrSkuToken(a.value)).filter(Boolean).join("-");
          keptSku = claimUniqueSku(`${baseSkuClean}-${suffix || idx + 1}`);
        }
        claimedExistingSkus.add(keptSku.toLowerCase());
        return { ...existing, sku: keptSku, attributes: combAttrs, combinationKey: key };
      }

      const suffix = combAttrs
        .map((a) => buildAttrSkuToken(a.value))
        .filter(Boolean)
        .join("-");

      const variantImgs = images[0] ? [images[0]] : [];
      const uniqueSku = claimUniqueSku(`${baseSkuClean}-${suffix || idx + 1}`);
      claimedExistingSkus.add(uniqueSku.toLowerCase());

      return {
        sku: uniqueSku,
        attributes: combAttrs,
        combinationKey: key,
        currentVendorPrice: form.purchasePrice !== "" ? String(form.purchasePrice) : "",
        currentStock: totalCount === 1 && form.stock !== "" ? String(form.stock) : "0",
        image: variantImgs[0] || "",
        images: variantImgs,
        isActive: true,
      };
    });

    setProductVariants(generated);
    toast.success(`Generated ${generated.length} variant combination${generated.length === 1 ? "" : "s"}!`);
  };

  // ── Variant Row & Bulk Handlers ──
  const handleVariantChange = (idx, field, val) => {
    setProductVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, [field]: val } : v)));
  };

  const removeVariant = (idx) => {
    setProductVariants((prev) => prev.filter((_, i) => i !== idx));
  };

  const applyBulkVendorPrice = () => {
    const num = Number(bulkVendorPrice);
    if (bulkVendorPrice === "" || isNaN(num) || num < 0) {
      toast.error("Enter a valid non-negative Vendor Purchase Price");
      return;
    }
    setProductVariants((prev) => prev.map((v) => ({ ...v, currentVendorPrice: String(num) })));
    toast.success(`Applied Vendor Purchase Price AED ${num} to all ${productVariants.length} variants`);
  };

  const applyBulkStock = () => {
    const num = Number(bulkStock);
    if (bulkStock === "" || isNaN(num) || num < 0) {
      toast.error("Enter a valid non-negative stock quantity");
      return;
    }
    setProductVariants((prev) => prev.map((v) => ({ ...v, currentStock: String(num) })));
    toast.success(`Applied stock of ${num} to all ${productVariants.length} variants`);
  };

  const applyBulkImage = () => {
    const trimmed = (bulkImageUrl || "").trim();
    if (!trimmed) {
      toast.error("Enter an image URL or upload an image first");
      return;
    }
    setProductVariants((prev) => prev.map((v) => ({ ...v, image: trimmed, images: [trimmed] })));
    setBulkImageUrl("");
    toast.success(`Applied image to all ${productVariants.length} variants`);
  };

  const handleVariantFileUpload = async (idx, e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setVariantUploadingIdx(idx);
    try {
      const uploadedUrls = [];
      for (const file of files) {
        const res = await uploadAPI.uploadImage(file);
        if (res?.url) uploadedUrls.push(res.url);
      }
      if (uploadedUrls.length > 0) {
        setProductVariants((prev) =>
          prev.map((curr, i) => {
            if (i !== idx) return curr;
            const existingImgs = Array.isArray(curr.images) ? curr.images : curr.image ? [curr.image] : [];
            const merged = [...existingImgs, ...uploadedUrls];
            return { ...curr, image: merged[0] || "", images: merged };
          })
        );
        toast.success(`${uploadedUrls.length} variant image(s) uploaded!`);
      }
    } catch (err) {
      toast.error("Upload failed: " + err.message);
    } finally {
      setVariantUploadingIdx(null);
      e.target.value = "";
    }
  };

  const handleAddVariantImageUrl = (idx, url) => {
    const trimmed = (url || "").trim();
    if (!trimmed) return;
    setProductVariants((prev) =>
      prev.map((curr, i) => {
        if (i !== idx) return curr;
        const existingImgs = Array.isArray(curr.images) ? curr.images : curr.image ? [curr.image] : [];
        const merged = [...existingImgs, trimmed];
        return { ...curr, image: merged[0] || "", images: merged };
      })
    );
  };

  const handleRemoveVariantImage = (idx, imgIdx) => {
    setProductVariants((prev) =>
      prev.map((curr, i) => {
        if (i !== idx) return curr;
        const existingImgs = Array.isArray(curr.images) ? curr.images : curr.image ? [curr.image] : [];
        const nextImgs = existingImgs.filter((_, j) => j !== imgIdx);
        return { ...curr, image: nextImgs[0] || "", images: nextImgs };
      })
    );
  };

  const applyImagesToSameColor = (sourceIdx) => {
    const sourceVar = productVariants[sourceIdx];
    const colorVal = getColorAttr(sourceVar)?.value;
    if (!colorVal) return;
    const srcImgs =
      Array.isArray(sourceVar.images) && sourceVar.images.length > 0
        ? sourceVar.images
        : sourceVar.image
          ? [sourceVar.image]
          : [];
    if (srcImgs.length === 0) {
      toast.error("Upload at least one image on this variant first");
      return;
    }
    let updatedCount = 0;
    setProductVariants((prev) =>
      prev.map((v) => {
        if (getColorAttr(v)?.value?.toLowerCase() === colorVal.toLowerCase()) {
          updatedCount++;
          return { ...v, image: srcImgs[0] || "", images: [...srcImgs] };
        }
        return v;
      })
    );
    toast.success(`Applied images to all "${colorVal}" variants (${updatedCount})!`);
  };

  // ── Product Standard Image Handlers ──
  const handleStandardImageUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingStdImg(true);
    try {
      const urls = [];
      for (const file of files) {
        const res = await uploadAPI.uploadImage(file);
        if (res?.url) urls.push(res.url);
      }
      if (urls.length > 0) {
        setImages((prev) => [...prev, ...urls]);
        toast.success(`${urls.length} standard image(s) uploaded!`);
      }
    } catch (err) {
      toast.error("Image upload failed: " + err.message);
    } finally {
      setUploadingStdImg(false);
      e.target.value = "";
    }
  };

  const handleAddStandardImageLink = () => {
    const trimmed = (imageLinkInput || "").trim();
    if (!trimmed) return;
    if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://") && !trimmed.startsWith("data:")) {
      toast.error("Enter a valid image URL starting with http:// or https://");
      return;
    }
    setImages((prev) => [...prev, trimmed]);
    setImageLinkInput("");
    toast.success("Standard image link added!");
  };

  // ── Computed Summary for Variants ──
  const hasVariants = productVariants.length > 0;
  const activeVariants = productVariants.filter((v) => v.isActive !== false);
  const variantTotalStock = activeVariants.reduce((sum, v) => sum + (Number(v.currentStock) || 0), 0);
  const variantTotalPayable = activeVariants.reduce(
    (sum, v) => sum + (Number(v.currentStock) || 0) * (Number(v.currentVendorPrice) || 0),
    0
  );
  const activeVendorPrices = activeVariants
    .map((v) => (v.currentVendorPrice !== "" && v.currentVendorPrice != null ? Number(v.currentVendorPrice) : null))
    .filter((n) => n !== null && Number.isFinite(n) && n >= 0);
  const minVendorPrice = activeVendorPrices.length > 0 ? Math.min(...activeVendorPrices) : 0;
  const maxVendorPrice = activeVendorPrices.length > 0 ? Math.max(...activeVendorPrices) : 0;

  // ── Submit ──
  const handleSave = async () => {
    if (!form.name.trim()) return toast.error("Purchased Product Name is required");
    if (!form.sku.trim()) return toast.error("SKU is required");
    if (!form.category) return toast.error("Category is required");
    if (!form.warehouse && warehouses.length > 0) return toast.error("Warehouse is required");

    let cleanVariants = [];
    if (hasVariants) {
      const seenSkus = new Set();
      for (const v of productVariants) {
        const vLabel = (v.attributes || []).map((a) => `${a.name}: ${a.value}`).join(", ") || v.sku;
        let skuTrimmed = (v.sku || "").trim();
        if (!skuTrimmed) return toast.error(`SKU is required for variant "${vLabel}"`);
        if (seenSkus.has(skuTrimmed.toLowerCase())) {
          const baseDup = skuTrimmed;
          let suffixNum = 2;
          while (seenSkus.has(`${baseDup}-${suffixNum}`.toLowerCase())) {
            suffixNum += 1;
          }
          skuTrimmed = `${baseDup}-${suffixNum}`;
        }
        seenSkus.add(skuTrimmed.toLowerCase());

        const vCost = Number(v.currentVendorPrice);
        if (v.currentVendorPrice === "" || isNaN(vCost) || vCost < 0) {
          return toast.error(`Enter a valid Vendor Purchase Price (≥ 0) for variant "${vLabel}"`);
        }
        const vStock = Number(v.currentStock);
        if (isNaN(vStock) || vStock < 0) {
          return toast.error(`Enter a valid Stock quantity (≥ 0) for variant "${vLabel}"`);
        }
        const cleanVarAttrs = (Array.isArray(v.attributes) ? v.attributes : []).map((a) => ({
          name: String(a?.name || "").trim(),
          value: String(a?.value || "").trim(),
        }));
        if (cleanVarAttrs.some((a) => !a.name || !a.value)) {
          return toast.error(`Fill in all attribute values for variant "${skuTrimmed}"`);
        }
        const vImgs = Array.isArray(v.images) && v.images.length > 0 ? v.images : v.image ? [v.image] : [];
        cleanVariants.push({
          sku: skuTrimmed,
          attributes: cleanVarAttrs,
          combinationKey: buildCombinationKey(cleanVarAttrs),
          currentVendorPrice: vCost,
          currentStock: vStock,
          image: vImgs[0] || "",
          images: vImgs,
          warehouse: form.warehouse || warehouses[0]?.name || "Central Warehouse",
          isActive: v.isActive !== false,
        });
      }
      if (variantTotalStock <= 0) {
        return toast.error("Allocate stock (> 0) to at least one active variant");
      }
    } else {
      if (form.purchasePrice === "" || Number(form.purchasePrice) < 0) {
        return toast.error("Enter a valid Vendor Purchase Price");
      }
      if (!form.stock || Number(form.stock) <= 0) {
        return toast.error("Enter a valid Stock quantity (> 0)");
      }
    }

    const cleanAttributes = productAttributes
      .filter((a) => a.name.trim() && Array.isArray(a.values) && a.values.length > 0)
      .map((a, aIdx) => ({
        id: a.id || `attr-${aIdx}`,
        name: a.name.trim(),
        label: (a.label || a.name).trim(),
        displayType: "button",
        displayOrder: a.displayOrder ?? aIdx,
        controlsGallery: false,
        isFilterable: true,
        isVariant: a.isVariant !== false,
        values: a.values
          .map((v, vIdx) => ({
            id: v.id || `val-${aIdx}-${vIdx}`,
            value: String(v.value || v.label || "").trim(),
            label: String(v.label || v.value || "").trim(),
            image: "",
            colorCode: "",
            isActive: v.isActive !== false,
            displayOrder: vIdx,
          }))
          .filter((v) => v.value),
      }));

    await onSubmit({
      name: form.name.trim(),
      sku: form.sku.trim(),
      category: form.category,
      subCategory: form.subCategory || "",
      warehouse: form.warehouse || warehouses[0]?.name || "Central Warehouse",
      purchaseCost: hasVariants ? minVendorPrice : parseFloat(form.purchasePrice) || 0,
      stock: hasVariants ? variantTotalStock : parseInt(form.stock, 10) || 0,
      paidAmount: parseFloat(form.paidAmount) || 0,
      paymentMethod: form.paymentMethod || "Bank Transfer",
      description: form.description || "",
      notes: form.notes || "",
      images,
      attributes: cleanAttributes,
      variants: cleanVariants,
    });
  };

  const iS = {
    width: "100%",
    borderRadius: 8,
    border: "1px solid #d1d5db",
    padding: "8px 12px",
    fontSize: 13,
    outline: "none",
    fontFamily: "inherit",
    background: "#fff",
    color: "#374151",
  };
  const lS = { display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 4 };

  const activeVariantAttrs = productAttributes.filter(
    (a) => a.name.trim() && Array.isArray(a.values) && a.values.length > 0 && a.isVariant !== false
  );

  return (
    <div
      className="vd2-overlay"
      style={{ zIndex: 1200 }}
      onClick={() => !saving && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#fff",
          borderRadius: 18,
          width: "96vw",
          maxWidth: 1140,
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          boxShadow: "0 24px 60px rgba(0,0,0,0.22)",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "18px 24px",
            borderBottom: "1px solid #e5e7eb",
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: "#111827" }}>
              Add Purchased Product from Vendor
            </h2>
            <p style={{ margin: "3px 0 0", fontSize: 12, color: "#6b7280" }}>
              Create product variants, set Vendor Purchase Prices &amp; standard images for <strong>{vendorName}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            style={{ background: "none", border: "none", cursor: "pointer", color: "#9ca3af", padding: 4 }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div style={{ padding: "20px 24px", overflowY: "auto", flex: 1 }}>
          {/* Row 1: Name & SKU */}
          <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 14, marginBottom: 14 }}>
            <div>
              <label style={lS}>Purchased Product Name <span style={{ color: "#ef4444" }}>*</span></label>
              <input
                value={form.name}
                onChange={(e) => setField("name", e.target.value)}
                placeholder="Enter product name"
                style={iS}
              />
            </div>
            <div>
              <label style={lS}>Parent SKU <span style={{ color: "#ef4444" }}>*</span></label>
              <input
                value={form.sku}
                onChange={(e) => setField("sku", e.target.value)}
                placeholder="e.g., WBH-001"
                style={iS}
              />
            </div>
          </div>

          {/* Row 2: Category, Subcategory, Warehouse */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14, marginBottom: 14 }}>
            <div>
              <label style={lS}>Parent Category <span style={{ color: "#ef4444" }}>*</span></label>
              <select
                value={form.category}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((prev) => ({ ...prev, category: val, subCategory: "" }));
                  if (!val) setSuggestedCategoryAttrs([]);
                }}
                style={{ ...iS, cursor: "pointer" }}
              >
                <option value="">-- Select Category --</option>
                {categories.map((c) => (
                  <option key={c._id || c.name} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={lS}>Subcategory</label>
              <select
                value={form.subCategory}
                onChange={(e) => setField("subCategory", e.target.value)}
                disabled={!form.category || subCategories.length === 0}
                style={{ ...iS, cursor: subCategories.length ? "pointer" : "not-allowed", background: subCategories.length ? "#fff" : "#f9fafb" }}
              >
                <option value="">{subCategories.length ? "-- Select Subcategory --" : "No subcategories"}</option>
                {subCategories.map((sc) => (
                  <option key={sc._id || sc.name} value={sc.name}>{sc.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={lS}>Warehouse (Destination) <span style={{ color: "#ef4444" }}>*</span></label>
              <select
                value={form.warehouse}
                onChange={(e) => setField("warehouse", e.target.value)}
                style={{ ...iS, cursor: "pointer" }}
              >
                <option value="">-- Select Warehouse --</option>
                {warehouses.map((w) => (
                  <option key={w._id || w.name} value={w.name}>
                    {w.name} {w.code ? `(${w.code})` : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 3: Vendor Purchase Price & Stock (Summary when variants exist, Direct inputs when single) */}
          {!hasVariants && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
              <div>
                <label style={lS}>Vendor Purchase Price (AED) <span style={{ color: "#ef4444" }}>*</span></label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.purchasePrice}
                  onChange={(e) => setField("purchasePrice", e.target.value)}
                  placeholder="e.g., 150.00"
                  style={iS}
                />
              </div>
              <div>
                <label style={lS}>Purchased Stock Quantity <span style={{ color: "#ef4444" }}>*</span></label>
                <input
                  type="number"
                  min="1"
                  value={form.stock}
                  onChange={(e) => setField("stock", e.target.value)}
                  placeholder="e.g., 50"
                  style={iS}
                />
              </div>
            </div>
          )}

          {/* Row 4: Paid Amount & Payment Method */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
            <div>
              <label style={lS}>Paid Amount to Vendor (AED) (Optional)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.paidAmount}
                onChange={(e) => setField("paidAmount", e.target.value)}
                placeholder="0.00"
                style={iS}
              />
            </div>
            <div>
              <label style={lS}>Payment Method</label>
              <select
                value={form.paymentMethod}
                onChange={(e) => setField("paymentMethod", e.target.value)}
                style={{ ...iS, cursor: "pointer" }}
              >
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="In Hand">In Hand</option>
                <option value="Cash & Cheques">Cash &amp; Cheques</option>
                <option value="Credit">Credit</option>
              </select>
            </div>
          </div>

          {/* Row 5: Description & Notes */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 20 }}>
            <div>
              <label style={lS}>Description (Optional)</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setField("description", e.target.value)}
                placeholder="Product description..."
                style={{ ...iS, resize: "none" }}
              />
            </div>
            <div>
              <label style={lS}>Purchase / Invoice Note (Optional)</label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setField("notes", e.target.value)}
                placeholder="Invoice #, batch note, or payment remarks..."
                style={{ ...iS, resize: "none" }}
              />
            </div>
          </div>

          {/* ══════════ DYNAMIC PRODUCT VARIANTS & ATTRIBUTES (EXACT PRODUCTS PAGE UI, WITHOUT UI DISPLAY CONTROLS) ══════════ */}
          <div
            style={{
              background: "#fff",
              border: "1px solid #e5e7eb",
              borderRadius: 14,
              padding: "16px 18px",
              marginBottom: 20,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 14, fontWeight: 700, color: "#111827" }}>
                  <Layers size={16} color="#ea580c" />
                  <span>Dynamic Product Variants &amp; Attributes</span>
                </div>
                <p style={{ margin: "2px 0 0", fontSize: 12, color: "#6b7280" }}>
                  Define dynamic attributes (e.g. Color, Size, RAM, Storage) and generate purchasable combinations with Vendor Purchase Prices.
                </p>
              </div>
              <button
                type="button"
                onClick={() => addAttribute("", [])}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "7px 14px",
                  borderRadius: 8,
                  border: "1px solid #fdba74",
                  background: "#fff7ed",
                  color: "#ea580c",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <Plus size={14} /> Add Custom Attribute
              </button>
            </div>

            {/* Category Suggestions (Dashed Pill Bar matching Screenshot 2) */}
            {suggestedCategoryAttrs.length > 0 && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                  marginBottom: 14,
                  padding: "10px 14px",
                  background: "#fffbf5",
                  borderRadius: 10,
                  border: "1px dashed #fdba74",
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 700, color: "#c2410c" }}>✨ Category Suggestions:</span>
                <span style={{ fontSize: 12, color: "#6b7280" }}>Click to add:</span>
                {suggestedCategoryAttrs.map((sa, idx) => {
                  const sName = typeof sa === "string" ? sa : sa.name;
                  const sVals = Array.isArray(sa?.values) ? sa.values : [];
                  const alreadyAdded = productAttributes.some(
                    (a) => a.name.toLowerCase() === String(sName || "").toLowerCase()
                  );
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() => addAttribute(sName, sVals)}
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        padding: "3px 10px",
                        borderRadius: 8,
                        border: alreadyAdded ? "1px solid #e5e7eb" : "1px solid #fdba74",
                        background: alreadyAdded ? "#f3f4f6" : "#fff7ed",
                        color: alreadyAdded ? "#9ca3af" : "#c2410c",
                        cursor: alreadyAdded ? "default" : "pointer",
                      }}
                    >
                      {alreadyAdded ? `✓ ${sName}${sVals.length ? ` (${sVals.length})` : ""}` : `+ ${sName}${sVals.length ? ` (${sVals.length})` : ""}`}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Attribute Cards (Clean white card style matching Screenshot 2, NO UI Display selector) */}
            {productAttributes.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 16 }}>
                {productAttributes.map((attr, aIdx) => (
                  <div
                    key={attr.id || aIdx}
                    style={{
                      background: "#fff",
                      border: "1px solid #e5e7eb",
                      borderRadius: 12,
                      padding: "14px 16px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 800,
                          color: "#fff",
                          background: "#ea580c",
                          borderRadius: 6,
                          padding: "3px 8px",
                        }}
                      >
                        #{aIdx + 1}
                      </span>
                      <div style={{ display: "inline-flex", gap: 2 }}>
                        <button
                          type="button"
                          onClick={() => moveAttribute(aIdx, -1)}
                          disabled={aIdx === 0}
                          title="Move up"
                          style={{ background: "none", border: "none", cursor: aIdx === 0 ? "default" : "pointer", color: aIdx === 0 ? "#d1d5db" : "#6b7280", padding: 3 }}
                        >
                          <ArrowUp size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveAttribute(aIdx, 1)}
                          disabled={aIdx === productAttributes.length - 1}
                          title="Move down"
                          style={{ background: "none", border: "none", cursor: aIdx === productAttributes.length - 1 ? "default" : "pointer", color: aIdx === productAttributes.length - 1 ? "#d1d5db" : "#6b7280", padding: 3 }}
                        >
                          <ArrowDown size={13} />
                        </button>
                      </div>
                      <input
                        type="text"
                        placeholder="Attribute Name (e.g. Color, Size, RAM)"
                        value={attr.name}
                        onChange={(e) => updateAttributeField(aIdx, "name", e.target.value)}
                        style={{ ...iS, width: 220, padding: "6px 10px", fontWeight: 700, color: "#111827" }}
                      />
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 600, color: "#374151", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={attr.isVariant !== false}
                          onChange={(e) => updateAttributeField(aIdx, "isVariant", e.target.checked)}
                          style={{ accentColor: "#ea580c" }}
                        />
                        Creates Variants
                      </label>
                      <button
                        type="button"
                        onClick={() => removeAttribute(aIdx)}
                        title="Delete Attribute"
                        style={{ marginLeft: "auto", background: "none", border: "none", cursor: "pointer", color: "#ef4444", padding: 4 }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>

                    <div style={{ fontSize: 11, fontWeight: 700, color: "#4b5563", marginBottom: 8 }}>
                      Configured Values ({(attr.values || []).length}):
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
                      {(attr.values || []).map((val, vIdx) => (
                        <div
                          key={val.id || vIdx}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            padding: "6px 10px",
                            background: "#f9fafb",
                            borderRadius: 8,
                            border: "1px solid #f1f5f9",
                          }}
                        >
                          <span style={{ fontSize: 11, fontWeight: 600, color: "#9ca3af", minWidth: 22 }}>
                            #{vIdx + 1}
                          </span>
                          <input
                            type="text"
                            value={val.value}
                            onChange={(e) => updateAttributeValue(aIdx, vIdx, e.target.value)}
                            placeholder="Value"
                            style={{ ...iS, width: 180, padding: "5px 10px", fontSize: 12 }}
                          />
                          <button
                            type="button"
                            onClick={() => removeAttributeValue(aIdx, vIdx)}
                            title="Remove value"
                            style={{ marginLeft: "auto", background: "none", border: "none", cursor: "pointer", color: "#9ca3af", padding: 4 }}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <input
                        type="text"
                        placeholder="Type new value & Enter..."
                        value={newAttrValueInput[aIdx] || ""}
                        onChange={(e) => setNewAttrValueInput((prev) => ({ ...prev, [aIdx]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === ",") {
                            e.preventDefault();
                            addAttributeValue(aIdx, newAttrValueInput[aIdx]);
                          }
                        }}
                        style={{ ...iS, width: 210, padding: "6px 10px", fontSize: 12 }}
                      />
                      <button
                        type="button"
                        onClick={() => addAttributeValue(aIdx, newAttrValueInput[aIdx])}
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: "#16a34a",
                          background: "#f0fdf4",
                          border: "1px solid #bbf7d0",
                          borderRadius: 6,
                          padding: "6px 12px",
                          cursor: "pointer",
                        }}
                      >
                        + Add Value
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Combination Generator Banner (Exact Screenshot 1 Gradient Banner) */}
            {activeVariantAttrs.length > 0 && (
              <div
                style={{
                  background: "linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)",
                  border: "1.5px solid #fdba74",
                  borderRadius: 12,
                  padding: "14px 18px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 12,
                  marginBottom: productVariants.length > 0 ? 16 : 0,
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700, color: "#9a3412" }}>
                    <Sparkles size={16} color="#ea580c" />
                    <span>
                      {activeVariantAttrs.map((a) => `${a.name} (${a.values.length})`).join(" × ")} ={" "}
                      <strong style={{ color: "#ea580c", fontSize: 15 }}>
                        {activeVariantAttrs.reduce((acc, a) => acc * a.values.length, 1)} Combinations
                      </strong>
                    </span>
                  </div>
                  <p style={{ margin: "2px 0 0", fontSize: 11, color: "#c2410c" }}>
                    Regenerating automatically preserves your existing entered Vendor Purchase Prices, stock counts, images, and custom SKUs!
                  </p>
                </div>

                <button
                  type="button"
                  onClick={generateCombinations}
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: "#fff",
                    background: "linear-gradient(135deg, #ea580c 0%, #c2410c 100%)",
                    border: "none",
                    borderRadius: 8,
                    padding: "8px 16px",
                    cursor: "pointer",
                    boxShadow: "0 2px 6px rgba(234, 88, 12, 0.3)",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <RefreshCw size={14} />
                  {productVariants.length > 0 ? "Regenerate Combinations" : "Generate All Combinations"}
                </button>
              </div>
            )}

            {/* Variant Combinations Card (Exact Screenshot 1 UI — Vendor Purchase Price + Stock + Variant Images ONLY) */}
            {productVariants.length > 0 && (
              <div
                style={{
                  background: "#fff",
                  border: "1px solid #e5e7eb",
                  borderRadius: 12,
                  overflow: "hidden",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
                }}
              >
                {/* Header & Bulk Actions Toolbar */}
                <div style={{ padding: "12px 16px", background: "#f9fafb", borderBottom: "1px solid #e5e7eb" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>
                        Variant Combinations ({productVariants.length})
                      </span>
                      <span style={{ fontSize: 11, background: "#dcfce7", color: "#166534", padding: "2px 8px", borderRadius: 12, fontWeight: 600 }}>
                        {activeVariants.length} Active
                      </span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      {distinctColors.length > 0 && (
                        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          <span style={{ fontSize: 11, fontWeight: 600, color: "#6b7280" }}>Color:</span>
                          <select
                            value={selectedColorFilter}
                            onChange={(e) => setSelectedColorFilter(e.target.value)}
                            style={{ ...iS, width: "auto", padding: "4px 8px", fontSize: 12, fontWeight: 600, color: "#111827" }}
                          >
                            <option value="all">All Colors ({productVariants.length})</option>
                            {distinctColors.map((c) => {
                              const count = productVariants.filter((v) => getColorAttr(v)?.value?.toLowerCase() === c.toLowerCase()).length;
                              return (
                                <option key={c} value={c}>
                                  {c} ({count})
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      )}
                      <input
                        type="text"
                        placeholder="Filter combinations (e.g. Black)..."
                        value={variantSearch}
                        onChange={(e) => setVariantSearch(e.target.value)}
                        style={{ ...iS, width: 190, padding: "4px 8px", fontSize: 12 }}
                      />
                    </div>
                  </div>

                  {/* Global Bulk Apply Toolbar (Vendor Price, Stock, Images ONLY) */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                      padding: "8px 12px",
                      background: "#fff",
                      borderRadius: 8,
                      border: "1px solid #e5e7eb",
                      fontSize: 12,
                    }}
                  >
                    <span style={{ fontWeight: 700, color: "#4b5563" }}>⚡ Global Bulk Apply:</span>
                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Vendor Price"
                        value={bulkVendorPrice}
                        onChange={(e) => setBulkVendorPrice(e.target.value)}
                        style={{ ...iS, width: 96, padding: "3px 6px", fontSize: 12 }}
                      />
                      <button
                        type="button"
                        onClick={applyBulkVendorPrice}
                        style={{ fontSize: 11, fontWeight: 600, padding: "4px 8px", background: "#f3f4f6", border: "1px solid #d1d5db", borderRadius: 6, cursor: "pointer" }}
                      >
                        Set All Vendor Price
                      </button>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <input
                        type="number"
                        min="0"
                        placeholder="Stock"
                        value={bulkStock}
                        onChange={(e) => setBulkStock(e.target.value)}
                        style={{ ...iS, width: 75, padding: "3px 6px", fontSize: 12 }}
                      />
                      <button
                        type="button"
                        onClick={applyBulkStock}
                        style={{ fontSize: 11, fontWeight: 600, padding: "4px 8px", background: "#f3f4f6", border: "1px solid #d1d5db", borderRadius: 6, cursor: "pointer" }}
                      >
                        Set All Stocks
                      </button>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                        <input
                          type="text"
                          placeholder="Paste image link or upload →"
                          value={bulkImageUrl}
                          onChange={(e) => setBulkImageUrl(e.target.value)}
                          style={{ ...iS, width: 210, padding: "3px 28px 3px 8px", fontSize: 12 }}
                        />
                        <label
                          title="Choose image from device to apply to all variants"
                          style={{
                            position: "absolute",
                            right: 3,
                            top: "50%",
                            transform: "translateY(-50%)",
                            width: 22,
                            height: 22,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background: "#f3f4f6",
                            border: "1px solid #d1d5db",
                            borderRadius: 4,
                            cursor: "pointer",
                            color: "#374151",
                          }}
                        >
                          <Upload size={12} />
                          <input
                            type="file"
                            accept="image/*"
                            style={{ display: "none" }}
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              try {
                                const res = await uploadAPI.uploadImage(file);
                                if (res?.url) {
                                  setBulkImageUrl(res.url);
                                  setProductVariants((prev) => prev.map((v) => ({ ...v, image: res.url, images: [res.url] })));
                                  toast.success(`Applied device image to all ${productVariants.length} variants!`);
                                }
                              } catch (err) {
                                toast.error("Upload failed: " + err.message);
                              }
                            }}
                          />
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={applyBulkImage}
                        style={{ fontSize: 11, fontWeight: 600, padding: "4px 10px", background: "#f3f4f6", border: "1px solid #d1d5db", borderRadius: 6, cursor: "pointer" }}
                      >
                        Set All Images
                      </button>
                    </div>
                  </div>
                </div>

                {/* Summary Strip (Matching Screenshot 1's Purchased / Allocated bar) */}
                <div
                  style={{
                    padding: "10px 16px",
                    background: "#f8fafc",
                    borderBottom: "1px solid #e2e8f0",
                    display: "flex",
                    alignItems: "center",
                    gap: 16,
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                      Total Stock Purchased:
                    </span>
                    <span style={{ fontSize: 13, fontWeight: 800, color: "#0f172a" }}>{variantTotalStock} units</span>
                  </div>
                  <span style={{ color: "#cbd5e1" }}>•</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                      Vendor Price Range:
                    </span>
                    <span style={{ fontSize: 13, fontWeight: 800, color: "#ea580c" }}>
                      {minVendorPrice === maxVendorPrice
                        ? `AED ${minVendorPrice.toFixed(2)}`
                        : `AED ${minVendorPrice.toFixed(2)} – AED ${maxVendorPrice.toFixed(2)}`}
                    </span>
                  </div>
                  <span style={{ color: "#cbd5e1" }}>•</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                      Total Payable to Vendor:
                    </span>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 800,
                        color: "#16a34a",
                        background: "#dcfce7",
                        padding: "2px 8px",
                        borderRadius: 12,
                      }}
                    >
                      AED {variantTotalPayable.toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Combinations Table (Exact Screenshot 1 Table Layout) */}
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, textAlign: "left" }}>
                    <thead>
                      <tr style={{ background: "#f9fafb", borderBottom: "1px solid #e5e7eb", color: "#6b7280", fontWeight: 600, fontSize: 11, textTransform: "uppercase" }}>
                        <th style={{ padding: "8px 12px", width: "22%" }}>Combination</th>
                        <th style={{ padding: "8px 12px", width: "17%" }}>Vendor Purchase Price *</th>
                        <th style={{ padding: "8px 12px", width: "11%" }}>Stock</th>
                        <th style={{ padding: "8px 12px", width: "36%" }}>Variant Images (Multi)</th>
                        <th style={{ padding: "8px 12px", width: "10%" }}>Status</th>
                        <th style={{ padding: "8px 12px", width: 40 }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {productVariants
                        .filter((v) => {
                          if (selectedColorFilter !== "all") {
                            const c = getColorAttr(v);
                            if (c && c.value.toLowerCase() !== selectedColorFilter.toLowerCase()) return false;
                          }
                          if (!variantSearch.trim()) return true;
                          const s = variantSearch.toLowerCase();
                          return (
                            (v.sku || "").toLowerCase().includes(s) ||
                            (v.attributes || []).some(
                              (a) => (a.value || "").toLowerCase().includes(s) || (a.name || "").toLowerCase().includes(s)
                            )
                          );
                        })
                        .map((v) => {
                          const realIdx = productVariants.findIndex((orig) => orig === v);
                          const isActive = v.isActive !== false;
                          const colorVal = getColorAttr(v)?.value;
                          const variantImagesList =
                            Array.isArray(v.images) && v.images.length > 0 ? v.images : v.image ? [v.image] : [];

                          return (
                            <tr
                              key={realIdx}
                              style={{
                                borderBottom: "1px solid #f3f4f6",
                                background: isActive ? "#fff" : "#fafafa",
                                opacity: isActive ? 1 : 0.6,
                              }}
                            >
                              {/* Combination pills */}
                              <td style={{ padding: "10px 12px" }}>
                                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                                  {(v.attributes || []).map((a, aI) => (
                                    <span
                                      key={aI}
                                      style={{
                                        fontSize: 11,
                                        fontWeight: 600,
                                        background: "#eff6ff",
                                        color: "#1d4ed8",
                                        padding: "2px 7px",
                                        borderRadius: 4,
                                        border: "1px solid #dbeafe",
                                      }}
                                    >
                                      {a.name}: {a.value}
                                    </span>
                                  ))}
                                </div>
                              </td>

                              {/* Vendor Purchase Price */}
                              <td style={{ padding: "10px 12px" }}>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  placeholder="Vendor AED"
                                  value={v.currentVendorPrice ?? ""}
                                  onChange={(e) => handleVariantChange(realIdx, "currentVendorPrice", e.target.value)}
                                  style={{ ...iS, width: 112, padding: "6px 10px", fontSize: 12, fontWeight: 600 }}
                                />
                              </td>

                              {/* Stock */}
                              <td style={{ padding: "10px 12px" }}>
                                <input
                                  type="number"
                                  min="0"
                                  placeholder="0"
                                  value={v.currentStock ?? ""}
                                  onChange={(e) => handleVariantChange(realIdx, "currentStock", e.target.value)}
                                  style={{ ...iS, width: 76, padding: "6px 10px", fontSize: 12, fontWeight: 600 }}
                                />
                              </td>

                              {/* Variant Images (Multi) — Exact Screenshot 1 stacked layout */}
                              <td style={{ padding: "10px 12px" }}>
                                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                    {variantImagesList.map((imgUrl, imgI) => (
                                      <div
                                        key={imgI}
                                        style={{
                                          position: "relative",
                                          width: 34,
                                          height: 34,
                                          borderRadius: 6,
                                          overflow: "visible",
                                          border: "1px solid #e5e7eb",
                                          background: "#f9fafb",
                                        }}
                                      >
                                        <img
                                          src={imgUrl}
                                          alt=""
                                          style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 5 }}
                                        />
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveVariantImage(realIdx, imgI)}
                                          style={{
                                            position: "absolute",
                                            top: -5,
                                            right: -5,
                                            width: 15,
                                            height: 15,
                                            borderRadius: "50%",
                                            border: "none",
                                            background: "#ef4444",
                                            color: "#fff",
                                            fontSize: 10,
                                            fontWeight: 700,
                                            cursor: "pointer",
                                            padding: 0,
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                          }}
                                        >
                                          ×
                                        </button>
                                      </div>
                                    ))}
                                    {variantImagesList.length > 0 && (
                                      <span style={{ fontSize: 11, color: "#6b7280" }}>
                                        ({variantImagesList.length} {variantImagesList.length === 1 ? "image" : "images"})
                                      </span>
                                    )}
                                    {colorVal && variantImagesList.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => applyImagesToSameColor(realIdx)}
                                        style={{
                                          fontSize: 11,
                                          fontWeight: 700,
                                          padding: "2px 8px",
                                          borderRadius: 6,
                                          border: "1px solid #fed7aa",
                                          background: "#fff7ed",
                                          color: "#ea580c",
                                          cursor: "pointer",
                                        }}
                                      >
                                        ⚡ Copy to all &quot;{colorVal}&quot;
                                      </button>
                                    )}
                                  </div>

                                  <div style={{ position: "relative", display: "flex", alignItems: "center", maxWidth: 260 }}>
                                    <input
                                      type="text"
                                      placeholder="Paste URL (press Enter to add) →"
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          e.preventDefault();
                                          handleAddVariantImageUrl(realIdx, e.currentTarget.value);
                                          e.currentTarget.value = "";
                                        }
                                      }}
                                      style={{ ...iS, width: "100%", padding: "5px 30px 5px 8px", fontSize: 11 }}
                                    />
                                    <label
                                      title="Upload image(s) from device"
                                      style={{
                                        position: "absolute",
                                        right: 4,
                                        width: 22,
                                        height: 22,
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        background: "#f3f4f6",
                                        border: "1px solid #d1d5db",
                                        borderRadius: 4,
                                        cursor: "pointer",
                                        color: "#374151",
                                      }}
                                    >
                                      <Upload size={11} />
                                      <input
                                        type="file"
                                        multiple
                                        accept="image/*"
                                        style={{ display: "none" }}
                                        onChange={(e) => handleVariantFileUpload(realIdx, e)}
                                      />
                                    </label>
                                  </div>
                                  {variantUploadingIdx === realIdx && (
                                    <span style={{ fontSize: 10, color: "#ea580c", fontWeight: 600 }}>Uploading...</span>
                                  )}
                                </div>
                              </td>

                              {/* Status */}
                              <td style={{ padding: "10px 12px" }}>
                                <button
                                  type="button"
                                  onClick={() => handleVariantChange(realIdx, "isActive", !isActive)}
                                  style={{
                                    fontSize: 10,
                                    fontWeight: 700,
                                    padding: "4px 10px",
                                    borderRadius: 999,
                                    border: "none",
                                    cursor: "pointer",
                                    textTransform: "uppercase",
                                    background: isActive ? "#dcfce7" : "#f3f4f6",
                                    color: isActive ? "#166534" : "#6b7280",
                                  }}
                                >
                                  {isActive ? "ACTIVE" : "INACTIVE"}
                                </button>
                              </td>

                              {/* Delete */}
                              <td style={{ padding: "10px 12px" }}>
                                <button
                                  type="button"
                                  onClick={() => removeVariant(realIdx)}
                                  title="Remove variant"
                                  style={{ background: "none", border: "none", color: "#ef4444", cursor: "pointer", padding: 4 }}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* ══════════ PRODUCT STANDARD IMAGE SETTING ══════════ */}
          <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 12, padding: "14px 16px" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 4 }}>
              Product Standard Image
            </div>
            <p style={{ margin: "0 0 10px", fontSize: 11, color: "#6b7280" }}>
              Upload product standard images or paste image URLs. If left empty and variants have images, the first variant image is used automatically.
            </p>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: images.length > 0 ? 12 : 0 }}>
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "7px 14px",
                  borderRadius: 8,
                  border: "1px solid #d1d5db",
                  background: "#fff",
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#374151",
                  cursor: "pointer",
                }}
              >
                <Upload size={14} />
                {uploadingStdImg ? "Uploading..." : "Upload Custom Standard Image"}
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={handleStandardImageUpload}
                />
              </label>
              <div style={{ display: "flex", alignItems: "center", gap: 6, flex: 1, minWidth: 220 }}>
                <input
                  type="text"
                  placeholder="Or paste image URL link..."
                  value={imageLinkInput}
                  onChange={(e) => setImageLinkInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddStandardImageLink();
                    }
                  }}
                  style={{ ...iS, padding: "7px 10px", fontSize: 12 }}
                />
                <button
                  type="button"
                  onClick={handleAddStandardImageLink}
                  style={{
                    padding: "7px 12px",
                    borderRadius: 8,
                    border: "1px solid #d1d5db",
                    background: "#fff",
                    fontSize: 12,
                    fontWeight: 600,
                    color: "#374151",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  + Add Link
                </button>
              </div>
            </div>
            {images.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                {images.map((url, idx) => (
                  <div
                    key={idx}
                    style={{
                      position: "relative",
                      width: 64,
                      height: 64,
                      borderRadius: 8,
                      overflow: "hidden",
                      border: "1px solid #d1d5db",
                      background: "#fff",
                    }}
                  >
                    <img src={url} alt={`std-${idx}`} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      style={{
                        position: "absolute",
                        top: 2,
                        right: 2,
                        width: 18,
                        height: 18,
                        borderRadius: "50%",
                        border: "none",
                        background: "rgba(0,0,0,0.65)",
                        color: "#fff",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 12,
            padding: "14px 24px",
            borderTop: "1px solid #e5e7eb",
            background: "#fafafa",
          }}
        >
          <button type="button" className="vd2-btn-cancel" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button
            type="button"
            className="vd2-btn-save"
            disabled={saving || uploadingStdImg}
            onClick={handleSave}
          >
            {saving ? "Recording Product..." : "Record Purchased Product"}
          </button>
        </div>
      </div>
    </div>
  );
}
