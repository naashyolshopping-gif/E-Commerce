/**
 * Lightweight namespaced TTL cache with deterministic mutation invalidation.
 * Ensures critical financial, inventory, product, and warehouse reads never serve stale data.
 */
class CacheService {
  constructor() {
    this.store = new Map();
  }

  _makeKey(namespace, key) {
    return `${namespace}:${key}`;
  }

  get(namespace, key) {
    const fullKey = this._makeKey(namespace, key);
    const entry = this.store.get(fullKey);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.store.delete(fullKey);
      return null;
    }
    return entry.value;
  }

  set(namespace, key, value, ttlMs = 15000) {
    const fullKey = this._makeKey(namespace, key);
    this.store.set(fullKey, {
      value,
      expiresAt: ttlMs > 0 ? Date.now() + ttlMs : 0,
      createdAt: Date.now(),
    });
    return value;
  }

  delete(namespace, key) {
    this.store.delete(this._makeKey(namespace, key));
  }

  invalidateNamespace(namespace) {
    const prefix = `${namespace}:`;
    for (const k of this.store.keys()) {
      if (k.startsWith(prefix)) {
        this.store.delete(k);
      }
    }
  }

  invalidateVendor(vendorId) {
    if (vendorId) {
      this.delete("vendor_financials", String(vendorId));
      this.delete("vendor_purchase_history", String(vendorId));
    }
    this.invalidateNamespace("vendor_list");
    this.invalidateNamespace("product_list");
    this.invalidateNamespace("inventory_list");
    this.invalidateNamespace("dashboard");
  }

  invalidateInventory(inventoryId) {
    if (inventoryId) {
      this.delete("inventory", String(inventoryId));
    }
    this.invalidateNamespace("inventory_list");
    this.invalidateNamespace("product_list");
    this.invalidateNamespace("vendor_financials");
    this.invalidateNamespace("vendor_list");
    this.invalidateNamespace("warehouse_list");
    this.invalidateNamespace("dashboard");
    this.invalidateNamespace("notifications");
  }

  invalidateProduct(productId) {
    if (productId) {
      this.delete("product", String(productId));
    }
    this.invalidateNamespace("product_list");
    this.invalidateNamespace("inventory_list");
    this.invalidateNamespace("vendor_financials");
    this.invalidateNamespace("vendor_list");
    this.invalidateNamespace("warehouse_list");
    this.invalidateNamespace("categories");
    this.invalidateNamespace("homepage");
    this.invalidateNamespace("dashboard");
    this.invalidateNamespace("notifications");
  }

  invalidateWarehouse(warehouseId) {
    if (warehouseId) {
      this.delete("warehouse", String(warehouseId));
    }
    this.invalidateNamespace("warehouse_list");
    this.invalidateNamespace("inventory_list");
    this.invalidateNamespace("dashboard");
  }

  invalidateCategories() {
    this.invalidateNamespace("categories");
    this.invalidateNamespace("product_list");
    this.invalidateNamespace("homepage");
  }

  invalidateBanners() {
    this.invalidateNamespace("banners");
    this.invalidateNamespace("homepage");
  }

  invalidateSettings() {
    this.invalidateNamespace("settings");
  }

  invalidateHomePage() {
    this.invalidateNamespace("homepage");
  }

  invalidateNotifications() {
    this.invalidateNamespace("notifications");
  }

  clearAll() {
    this.store.clear();
  }
}

export const cacheService = new CacheService();
export default cacheService;
