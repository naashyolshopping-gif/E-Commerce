import Warehouse from "../models/Warehouse.js";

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
          currentOccupancy: 12400,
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
          currentOccupancy: 8900,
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
          currentOccupancy: 15200,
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

    res.status(200).json({ success: true, warehouses });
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
    res.status(200).json({ success: true, warehouse });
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

// @desc    Delete warehouse
// @route   DELETE /api/warehouses/:id
export const deleteWarehouse = async (req, res) => {
  try {
    const warehouse = await Warehouse.findByIdAndDelete(req.params.id);
    if (!warehouse) {
      return res.status(404).json({ success: false, message: "Warehouse not found" });
    }
    res.status(200).json({ success: true, message: "Warehouse deleted successfully" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
