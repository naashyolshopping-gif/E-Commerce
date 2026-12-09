import Warehouse from "../models/Warehouse.js";
import Inventory from "../models/Inventory.js";
import Product from "../models/Product.js";
import cacheService from "../services/cacheService.js";
import { buildMovementEntry } from "../services/stockService.js";
import { notifyWarehouseUpdated, notifyInventoryUpdated } from "../services/realtimeService.js";

/**
 * Dynamically computes and updates the live stock occupancy for a warehouse based on:
 * - Products purchased from vendors assigned to this warehouse
 * - Inventory items stored in this warehouse
 * - Product variants currently in stock at this warehouse
 */
export const calculateWarehouseOccupancy = async (warehouse) => {
  if (!warehouse) return 0;
  const wId = warehouse._id.toString();
  const wName = (warehouse.name || "").trim();
  const wCode = (warehouse.code || "").trim();

  const escapedName = wName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escapedCode = wCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  const whConditions = [
    ...(wName ? [{ warehouse: wName }] : []),
    ...(wCode ? [{ warehouse: wCode }] : []),
    { warehouse: wId },
    ...(escapedName ? [{ warehouse: new RegExp(`^${escapedName}$`, "i") }] : []),
    ...(escapedCode ? [{ warehouse: new RegExp(`^${escapedCode}$`, "i") }] : []),
  ];

  // 1. Inventory stock (deduplicated against linked Product records)
  const invItems = await Inventory.find({ $or: whConditions }).select("_id currentStock sku product").lean();
  const invById = new Set(invItems.map((it) => String(it._id)));
  const invProductIds = new Set(invItems.map((it) => it.product ? String(it.product) : "").filter(Boolean));
  const invSkus = new Set(invItems.map((it) => (it.sku || "").trim().toLowerCase()).filter(Boolean));
  const invStock = invItems.reduce((acc, it) => acc + Math.max(0, Number(it.currentStock) || 0), 0);

  // 2. Unlinked Product variants stock at this warehouse (avoid double-counting items already in Inventory)
  const prodConditions = [
    ...whConditions,
    ...(wName ? [{ "variants.warehouse": wName }] : []),
    ...(wCode ? [{ "variants.warehouse": wCode }] : []),
    { "variants.warehouse": wId },
    ...(escapedName ? [{ "variants.warehouse": new RegExp(`^${escapedName}$`, "i") }] : []),
    ...(escapedCode ? [{ "variants.warehouse": new RegExp(`^${escapedCode}$`, "i") }] : []),
  ];

  const prods = await Product.find({ $or: prodConditions }).select("_id inventory warehouse variants").lean();
  let unlinkedProdStock = 0;
  for (const p of prods) {
    const isLinkedToCountedInv =
      (p.inventory && invById.has(String(p.inventory))) ||
      invProductIds.has(String(p._id));
    if (isLinkedToCountedInv) continue;

    for (const v of (p.variants || [])) {
      if (v.isActive === false) continue;
      if (v.sku && invSkus.has(String(v.sku).trim().toLowerCase())) continue;
      const vWh = (v.warehouse || p.warehouse || "").trim();
      const matches =
        vWh === wName ||
        vWh === wCode ||
        vWh === wId ||
        (wName && vWh.toLowerCase() === wName.toLowerCase()) ||
        (wCode && vWh.toLowerCase() === wCode.toLowerCase());
      if (matches) {
        unlinkedProdStock += Math.max(0, Number(v.currentStock) || 0);
      }
    }
  }

  // Authoritative warehouse occupancy = deduplicated Inventory stock + unlinked Product variant stock
  const liveStock = invStock + unlinkedProdStock;

  // Synchronize document in MongoDB if it differs
  if (warehouse.currentOccupancy !== liveStock) {
    await Warehouse.findByIdAndUpdate(warehouse._id, { currentOccupancy: liveStock });
    warehouse.currentOccupancy = liveStock;
  }

  return liveStock;
};

// @desc    Get all warehouses (with auto-seeding if empty)
// @route   GET /api/warehouses
export const getWarehouses = async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) {
      filter.status = req.query.status.toLowerCase().trim();
    }
    let warehouses = await Warehouse.find(filter).sort({ createdAt: -1 });

    if (warehouses.length === 0) {
      const defaultWarehouses = [
        {
          name: "Central Hub - Mumbai",
          code: "WH-MUM-01",
          contactPerson: "Rajesh Sharma",
          phone: "+91 98765 43210",
          email: "mumbai.hub@nashyol.com",
          address: "Sector 18, Vashi Logistics Park",
          city: "Navi Mumbai",
          state: "Maharashtra",
          pincode: "400705",
          capacity: 50000,
          currentOccupancy: 0,
          status: "active",
        },
        {
          name: "North Depot - Delhi NCR",
          code: "WH-DEL-02",
          contactPerson: "Amit Verma",
          phone: "+91 98111 22334",
          email: "delhi.depot@nashyol.com",
          address: "Plot 45, Udyog Vihar Phase 4",
          city: "Gurugram",
          state: "Haryana",
          pincode: "122015",
          capacity: 35000,
          currentOccupancy: 0,
          status: "active",
        },
        {
          name: "South Logistics - Bengaluru",
          code: "WH-BLR-03",
          contactPerson: "Priya Nair",
          phone: "+91 99000 11223",
          email: "blr.logistics@nashyol.com",
          address: "Electronic City Industrial Area",
          city: "Bengaluru",
          state: "Karnataka",
          pincode: "560100",
          capacity: 40000,
          currentOccupancy: 0,
          status: "active",
        },
      ];

      try {
        warehouses = await Warehouse.insertMany(defaultWarehouses);
      } catch (seedErr) {
        console.error("Auto-seed error for warehouses:", seedErr);
        warehouses = await Warehouse.find().sort({ createdAt: -1 });
      }
    }

    // Compute live stock occupancy for all returned warehouses dynamically
    const warehousesWithLiveOccupancy = await Promise.all(
      warehouses.map(async (w) => {
        const liveOccupancy = await calculateWarehouseOccupancy(w);
        const wObj = w.toObject ? w.toObject() : { ...w };
        wObj.currentOccupancy = liveOccupancy;
        return wObj;
      })
    );

    res.status(200).json({ success: true, warehouses: warehousesWithLiveOccupancy });
  } catch (error) {
    console.error("Error fetching warehouses:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get warehouse by ID
// @route   GET /api/warehouses/:id
export const getWarehouseById = async (req, res) => {
  try {
    const warehouse = await Warehouse.findById(req.params.id);
    if (!warehouse) {
      return res.status(404).json({ success: false, message: "Warehouse not found" });
    }
    const liveOccupancy = await calculateWarehouseOccupancy(warehouse);
    const wObj = warehouse.toObject ? warehouse.toObject() : { ...warehouse };
    wObj.currentOccupancy = liveOccupancy;
    res.status(200).json({ success: true, warehouse: wObj });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create new warehouse
// @route   POST /api/warehouses
export const createWarehouse = async (req, res) => {
  try {
    const { name, code, contactPerson, phone, email, address, city, state, pincode, capacity, status } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: "Warehouse name is required" });
    }

    if (!code || !code.trim()) {
      return res.status(400).json({ success: false, message: "Warehouse code is required" });
    }

    const cleanCode = code.trim().toUpperCase();
    if (!/^[A-Z0-9\-_]{2,20}$/.test(cleanCode)) {
      return res.status(400).json({ success: false, message: "Warehouse code must contain only letters, numbers, hyphens or underscores" });
    }

    const existingCode = await Warehouse.findOne({ code: cleanCode });
    if (existingCode) {
      return res.status(400).json({ success: false, message: `Warehouse code ${cleanCode} is already in use` });
    }

    // Phone validation: numbers only (optional leading +), 7 to 15 digits
    let cleanPhone = "";
    if (phone && phone.trim()) {
      cleanPhone = phone.trim().replace(/[\s\-\(\)]/g, "");
      if (!/^\+?[0-9]{7,15}$/.test(cleanPhone)) {
        return res.status(400).json({ success: false, message: "Contact phone must be digits only (7 to 15 digits, e.g. +971501234567)" });
      }
    }

    // Email validation: must have valid email format with @ and domain
    let cleanEmail = "";
    if (email && email.trim()) {
      cleanEmail = email.trim().toLowerCase();
      const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
      if (!emailRegex.test(cleanEmail)) {
        return res.status(400).json({ success: false, message: "Please provide a valid email address containing '@' and a domain (e.g. warehouse@nashyol.com)" });
      }
    }

    // Capacity validation: positive number
    const capNum = Number(capacity);
    if (capacity !== undefined && (isNaN(capNum) || capNum <= 0)) {
      return res.status(400).json({ success: false, message: "Storage capacity must be a positive number greater than 0" });
    }

    const warehouse = await Warehouse.create({
      name: name.trim(),
      code: cleanCode,
      contactPerson: contactPerson ? contactPerson.trim() : "",
      phone: cleanPhone || (phone ? phone.trim() : ""),
      email: cleanEmail,
      address: address ? address.trim() : "",
      city: city ? city.trim() : "",
      state: state ? state.trim() : "",
      pincode: pincode ? pincode.trim() : "",
      capacity: capNum || 10000,
      status: status || "active",
    });

    res.status(201).json({ success: true, warehouse });
  } catch (error) {
    console.error("Create warehouse error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update warehouse
// @route   PUT /api/warehouses/:id
export const updateWarehouse = async (req, res) => {
  try {
    const warehouse = await Warehouse.findById(req.params.id);
    if (!warehouse) {
      return res.status(404).json({ success: false, message: "Warehouse not found" });
    }

    if (req.body.code && req.body.code.trim().toUpperCase() !== warehouse.code) {
      const cleanCode = req.body.code.trim().toUpperCase();
      if (!/^[A-Z0-9\-_]{2,20}$/.test(cleanCode)) {
        return res.status(400).json({ success: false, message: "Warehouse code must contain only letters, numbers, hyphens or underscores" });
      }
      const existing = await Warehouse.findOne({ code: cleanCode, _id: { $ne: warehouse._id } });
      if (existing) {
        return res.status(400).json({ success: false, message: `Warehouse code ${cleanCode} is already in use` });
      }
      warehouse.code = cleanCode;
    }

    if (req.body.name !== undefined) {
      if (!req.body.name.trim()) {
        return res.status(400).json({ success: false, message: "Warehouse name cannot be empty" });
      }
      warehouse.name = req.body.name.trim();
    }

    if (req.body.phone !== undefined) {
      const p = req.body.phone.trim();
      if (p) {
        const cleanPhone = p.replace(/[\s\-\(\)]/g, "");
        if (!/^\+?[0-9]{7,15}$/.test(cleanPhone)) {
          return res.status(400).json({ success: false, message: "Contact phone must be digits only (7 to 15 digits)" });
        }
        warehouse.phone = cleanPhone;
      } else {
        warehouse.phone = "";
      }
    }

    if (req.body.email !== undefined) {
      const em = req.body.email.trim();
      if (em) {
        const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
        if (!emailRegex.test(em)) {
          return res.status(400).json({ success: false, message: "Please provide a valid email address with '@' and a domain" });
        }
        warehouse.email = em.toLowerCase();
      } else {
        warehouse.email = "";
      }
    }

    if (req.body.capacity !== undefined) {
      const capNum = Number(req.body.capacity);
      if (isNaN(capNum) || capNum <= 0) {
        return res.status(400).json({ success: false, message: "Storage capacity must be a positive number greater than 0" });
      }
      warehouse.capacity = capNum;
    }

    if (req.body.contactPerson !== undefined) warehouse.contactPerson = req.body.contactPerson.trim();
    if (req.body.address !== undefined) warehouse.address = req.body.address.trim();
    if (req.body.city !== undefined) warehouse.city = req.body.city.trim();
    if (req.body.state !== undefined) warehouse.state = req.body.state.trim();
    if (req.body.pincode !== undefined) warehouse.pincode = req.body.pincode.trim();
    if (req.body.currentOccupancy !== undefined) warehouse.currentOccupancy = Number(req.body.currentOccupancy);
    if (req.body.status !== undefined) warehouse.status = req.body.status;

    await warehouse.save();
    res.status(200).json({ success: true, warehouse });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Helper to transfer all inventory and product variant stocks from source to target warehouse
 */
export const transferWarehouseStockHelper = async (sourceWarehouse, targetWarehouse) => {
  const fromName = (sourceWarehouse.name || "").trim();
  const fromCode = (sourceWarehouse.code || "").trim();
  const fromId = sourceWarehouse._id.toString();

  const toName = (targetWarehouse.name || "").trim();

  const escapedName = fromName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escapedCode = fromCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  const whConditions = [
    ...(fromName ? [{ warehouse: fromName }] : []),
    ...(fromCode ? [{ warehouse: fromCode }] : []),
    { warehouse: fromId },
    ...(escapedName ? [{ warehouse: new RegExp(`^${escapedName}$`, "i") }] : []),
    ...(escapedCode ? [{ warehouse: new RegExp(`^${escapedCode}$`, "i") }] : []),
  ];

  // 1. Transfer Inventory items with movement audit logs
  const invItemsToMove = await Inventory.find({ $or: whConditions });
  let movedInvCount = 0;
  for (const inv of invItemsToMove) {
    const qty = Number(inv.currentStock) || 0;
    inv.warehouse = toName;
    inv.movements.unshift(
      buildMovementEntry({
        type: "in",
        movementCategory: "warehouse_transfer_in",
        units: qty,
        previousQuantity: qty,
        newQuantity: qty,
        sku: inv.sku,
        warehouse: toName,
        referenceId: `XFER-${fromCode || fromId.slice(-4)}->${targetWarehouse.code || targetWarehouse._id.toString().slice(-4)}`,
        reason: `Warehouse transfer from "${fromName}" to "${toName}"`,
        by: "Admin User",
      })
    );
    await inv.save();
    movedInvCount++;
    cacheService.invalidateInventory(inv._id);
    notifyInventoryUpdated({
      inventoryId: inv._id,
      productId: inv.product || null,
      sku: inv.sku,
      currentStock: inv.currentStock,
      warehouse: toName,
    });
  }
  const invRes = { modifiedCount: movedInvCount };

  // 2. Transfer Product variants
  const prodConditions = [
    ...whConditions,
    ...(fromName ? [{ "variants.warehouse": fromName }] : []),
    ...(fromCode ? [{ "variants.warehouse": fromCode }] : []),
    { "variants.warehouse": fromId },
    ...(escapedName ? [{ "variants.warehouse": new RegExp(`^${escapedName}$`, "i") }] : []),
    ...(escapedCode ? [{ "variants.warehouse": new RegExp(`^${escapedCode}$`, "i") }] : []),
  ];

  const prods = await Product.find({ $or: prodConditions });
  let movedVariantsCount = 0;
  for (const p of prods) {
    let changed = false;
    const pWh = (p.warehouse || "").trim();
    if (
      pWh === fromName ||
      pWh === fromCode ||
      pWh === fromId ||
      (fromName && pWh.toLowerCase() === fromName.toLowerCase()) ||
      (fromCode && pWh.toLowerCase() === fromCode.toLowerCase())
    ) {
      p.warehouse = toName;
      changed = true;
    }
    for (const v of (p.variants || [])) {
      const vWh = (v.warehouse || "").trim();
      if (
        vWh === fromName ||
        vWh === fromCode ||
        vWh === fromId ||
        (fromName && vWh.toLowerCase() === fromName.toLowerCase()) ||
        (fromCode && vWh.toLowerCase() === fromCode.toLowerCase())
      ) {
        v.warehouse = toName;
        changed = true;
        movedVariantsCount++;
      }
    }
    if (changed) {
      await p.save();
    }
  }

  // Recalculate occupancy of both warehouses
  await calculateWarehouseOccupancy(sourceWarehouse);
  await calculateWarehouseOccupancy(targetWarehouse);

  cacheService.invalidateWarehouse(sourceWarehouse._id);
  cacheService.invalidateWarehouse(targetWarehouse._id);
  notifyWarehouseUpdated({ warehouseId: sourceWarehouse._id, name: sourceWarehouse.name, currentOccupancy: sourceWarehouse.currentOccupancy });
  notifyWarehouseUpdated({ warehouseId: targetWarehouse._id, name: targetWarehouse.name, currentOccupancy: targetWarehouse.currentOccupancy });

  return {
    inventoryItemsMoved: invRes.modifiedCount || 0,
    productVariantsMoved: movedVariantsCount,
  };
};

// @desc    Transfer all stock between warehouses
// @route   POST /api/warehouses/:id/transfer-stock
export const transferWarehouseStock = async (req, res) => {
  try {
    const warehouse = await Warehouse.findById(req.params.id);
    if (!warehouse) {
      return res.status(404).json({ success: false, message: "Source warehouse not found" });
    }

    const targetWarehouseId = req.body?.targetWarehouseId || req.body?.destinationWarehouseId;
    if (!targetWarehouseId) {
      return res.status(400).json({ success: false, message: "Destination warehouse ID is required" });
    }

    if (targetWarehouseId.toString() === warehouse._id.toString()) {
      return res.status(400).json({ success: false, message: "Destination warehouse must be different from source warehouse" });
    }

    const targetWarehouse = await Warehouse.findById(targetWarehouseId);
    if (!targetWarehouse) {
      return res.status(404).json({ success: false, message: "Destination warehouse not found" });
    }

    const currentStock = await calculateWarehouseOccupancy(warehouse);
    const result = await transferWarehouseStockHelper(warehouse, targetWarehouse);

    res.status(200).json({
      success: true,
      message: `Successfully transferred ${currentStock.toLocaleString()} units of stock from "${warehouse.name}" to "${targetWarehouse.name}".`,
      result,
    });
  } catch (error) {
    console.error("Transfer warehouse stock error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete warehouse (requires moving stock first if warehouse holds inventory)
// @route   DELETE /api/warehouses/:id
export const deleteWarehouse = async (req, res) => {
  try {
    const warehouse = await Warehouse.findById(req.params.id);
    if (!warehouse) {
      return res.status(404).json({ success: false, message: "Warehouse not found" });
    }

    const liveStock = await calculateWarehouseOccupancy(warehouse);
    const targetWarehouseId = req.body?.targetWarehouseId || req.query?.targetWarehouseId || req.body?.destinationWarehouseId;

    if (liveStock > 0 && !targetWarehouseId) {
      return res.status(400).json({
        success: false,
        hasStock: true,
        stockCount: liveStock,
        message: `Cannot delete warehouse holding active inventory (${liveStock.toLocaleString()} units remaining). Please move stock to another warehouse before deleting.`,
      });
    }

    let transferMessage = "";
    if (targetWarehouseId) {
      if (targetWarehouseId.toString() === warehouse._id.toString()) {
        return res.status(400).json({ success: false, message: "Please select a valid destination warehouse different from the warehouse being deleted." });
      }

      const targetWarehouse = await Warehouse.findById(targetWarehouseId);
      if (!targetWarehouse) {
        return res.status(404).json({ success: false, message: "Destination warehouse for stock transfer not found" });
      }

      await transferWarehouseStockHelper(warehouse, targetWarehouse);
      transferMessage = ` All stock (${liveStock.toLocaleString()} units) was safely transferred to "${targetWarehouse.name}".`;
    }

    await Warehouse.findByIdAndDelete(warehouse._id);
    res.status(200).json({
      success: true,
      message: `Warehouse "${warehouse.name}" deleted successfully.${transferMessage}`,
    });
  } catch (error) {
    console.error("Delete warehouse error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};
