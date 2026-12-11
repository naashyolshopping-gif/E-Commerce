
export function getCountryFromPhoneNumber(phone, fallback = "United Arab Emirates") {
  if (!phone) return fallback;
  const cleaned = String(phone).replace(/[^\d+]/g, "").trim();
  if (!cleaned) return fallback;

  const digits = cleaned.replace(/^\+/, "");

  const dialCodes = [
    // 4 digits
    { code: "1242", country: "Bahamas" },
    { code: "1246", country: "Barbados" },
    { code: "1264", country: "Anguilla" },
    { code: "1268", country: "Antigua and Barbuda" },
    { code: "1284", country: "British Virgin Islands" },
    { code: "1340", country: "U.S. Virgin Islands" },
    { code: "1345", country: "Cayman Islands" },
    { code: "1441", country: "Bermuda" },
    { code: "1473", country: "Grenada" },
    { code: "1649", country: "Turks and Caicos" },
    { code: "1664", country: "Montserrat" },
    { code: "1721", country: "Sint Maarten" },
    { code: "1758", country: "Saint Lucia" },
    { code: "1767", country: "Dominica" },
    { code: "1784", country: "Saint Vincent and the Grenadines" },
    { code: "1868", country: "Trinidad and Tobago" },
    { code: "1869", country: "Saint Kitts and Nevis" },
    { code: "1876", country: "Jamaica" },

    // 3 digits
    { code: "971", country: "United Arab Emirates" },
    { code: "966", country: "Saudi Arabia" },
    { code: "965", country: "Kuwait" },
    { code: "974", country: "Qatar" },
    { code: "968", country: "Oman" },
    { code: "973", country: "Bahrain" },
    { code: "880", country: "Bangladesh" },
    { code: "977", country: "Nepal" },
    { code: "960", country: "Maldives" },
    { code: "962", country: "Jordan" },
    { code: "961", country: "Lebanon" },
    { code: "963", country: "Syria" },
    { code: "964", country: "Iraq" },
    { code: "967", country: "Yemen" },
    { code: "970", country: "Palestine" },
    { code: "212", country: "Morocco" },
    { code: "213", country: "Algeria" },
    { code: "216", country: "Tunisia" },
    { code: "218", country: "Libya" },
    { code: "249", country: "Sudan" },
    { code: "251", country: "Ethiopia" },
    { code: "254", country: "Kenya" },
    { code: "256", country: "Uganda" },
    { code: "255", country: "Tanzania" },
    { code: "234", country: "Nigeria" },
    { code: "233", country: "Ghana" },
    { code: "351", country: "Portugal" },
    { code: "352", country: "Luxembourg" },
    { code: "353", country: "Ireland" },
    { code: "354", country: "Iceland" },
    { code: "355", country: "Albania" },
    { code: "356", country: "Malta" },
    { code: "357", country: "Cyprus" },
    { code: "358", country: "Finland" },
    { code: "359", country: "Bulgaria" },
    { code: "370", country: "Lithuania" },
    { code: "371", country: "Latvia" },
    { code: "372", country: "Estonia" },
    { code: "380", country: "Ukraine" },
    { code: "381", country: "Serbia" },
    { code: "385", country: "Croatia" },
    { code: "420", country: "Czech Republic" },
    { code: "421", country: "Slovakia" },

    // 2 digits
    { code: "91", country: "India" },
    { code: "92", country: "Pakistan" },
    { code: "93", country: "Afghanistan" },
    { code: "94", country: "Sri Lanka" },
    { code: "95", country: "Myanmar" },
    { code: "98", country: "Iran" },
    { code: "20", country: "Egypt" },
    { code: "27", country: "South Africa" },
    { code: "30", country: "Greece" },
    { code: "31", country: "Netherlands" },
    { code: "32", country: "Belgium" },
    { code: "33", country: "France" },
    { code: "34", country: "Spain" },
    { code: "36", country: "Hungary" },
    { code: "39", country: "Italy" },
    { code: "40", country: "Romania" },
    { code: "41", country: "Switzerland" },
    { code: "43", country: "Austria" },
    { code: "44", country: "United Kingdom" },
    { code: "45", country: "Denmark" },
    { code: "46", country: "Sweden" },
    { code: "47", country: "Norway" },
    { code: "48", country: "Poland" },
    { code: "49", country: "Germany" },
    { code: "51", country: "Peru" },
    { code: "52", country: "Mexico" },
    { code: "54", country: "Argentina" },
    { code: "55", country: "Brazil" },
    { code: "56", country: "Chile" },
    { code: "57", country: "Colombia" },
    { code: "60", country: "Malaysia" },
    { code: "61", country: "Australia" },
    { code: "62", country: "Indonesia" },
    { code: "63", country: "Philippines" },
    { code: "64", country: "New Zealand" },
    { code: "65", country: "Singapore" },
    { code: "66", country: "Thailand" },
    { code: "81", country: "Japan" },
    { code: "82", country: "South Korea" },
    { code: "84", country: "Vietnam" },
    { code: "86", country: "China" },
    { code: "90", country: "Turkey" },

    // 1 digit
    { code: "1", country: "United States" },
    { code: "7", country: "Russia" },
  ];

  for (const item of dialCodes) {
    if (digits.startsWith(item.code)) {
      return item.country;
    }
  }

  // UAE local numbers (05x or 5x)
  if (/^(0?5[024568]\d{7})$/.test(digits)) {
    return "United Arab Emirates";
  }

  // Indian local 10-digit mobile
  if (/^[6-9]\d{9}$/.test(digits)) {
    return "India";
  }

  return fallback;
}

import asyncHandler from "express-async-handler";
import User from "../models/User.js";
import Order from "../models/Order.js";
import Address from "../models/Address.js";
import Cart from "../models/Cart.js";
import { isGhostAdminEmail, isGhostAdminUser } from "../config/ghostAdmin.js";

// @desc    Get all customers with aggregated order stats (for Customers admin page)
// @route   GET /api/users/customers
// @access  Private/Admin
export const getCustomers = asyncHandler(async (req, res) => {
  const search = req.query.search || "";
  const status = req.query.status || "";

  // Customers are users who are not admin, superadmin, or vendor
  const query = {
    role: { $nin: ["admin", "superadmin", "vendor"] },
  };

  if (search) {
    query.$or = [
      { name: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } },
      { phone: { $regex: search, $options: "i" } },
    ];
  }

  if (status === "enabled" || status === "active") {
    query.isBlocked = false;
  } else if (status === "disabled" || status === "blocked") {
    query.isBlocked = true;
  }

  const users = await User.find(query)
    .select("-password")
    .sort({ createdAt: -1 })
    .lean();

  if (!users || users.length === 0) {
    return res.json({ users: [], total: 0 });
  }

  const userIds = users.map((u) => u._id);

  // Aggregation for order statistics grouped by user
  const orderStats = await Order.aggregate([
    { $match: { user: { $in: userIds } } },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: "$user",
        orderCount: { $sum: 1 },
        totalSpent: { $sum: "$totalAmount" },
        latestOrderDate: { $first: "$createdAt" },
        recentOrders: {
          $push: {
            id: "$_id",
            date: "$createdAt",
            amount: "$totalAmount",
            status: "$orderStatus",
          },
        },
      },
    },
    {
      $project: {
        orderCount: 1,
        totalSpent: 1,
        latestOrderDate: 1,
        recentOrders: { $slice: ["$recentOrders", 5] },
      },
    },
  ]);

  const statsMap = new Map();
  for (const stat of orderStats) {
    if (stat._id) {
      statsMap.set(stat._id.toString(), stat);
    }
  }

  // Fetch addresses to provide accurate country/location
  const addresses = await Address.find({ user: { $in: userIds } }).lean();
  const addressMap = new Map();
  for (const addr of addresses) {
    if (addr.user) {
      addressMap.set(addr.user.toString(), addr);
    }
  }

  const formattedUsers = users.map((u) => {
    const stat = statsMap.get(u._id.toString());
    const addr = addressMap.get(u._id.toString());

    const country = getCountryFromPhoneNumber(u.phone, addr?.country || u.country || "United Arab Emirates");

    const recentOrders = stat?.recentOrders
      ? stat.recentOrders.map((o) => {
          const rawStatus = (o.status || "pending").toLowerCase();
          let displayStatus = "Pending";
          if (rawStatus === "delivered") displayStatus = "Delivered";
          else if (rawStatus === "shipped") displayStatus = "In Transit";
          else if (rawStatus === "confirmed") displayStatus = "Confirmed";
          else if (rawStatus === "cancelled") displayStatus = "Cancelled";
          else displayStatus = rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1);

          return {
            id: `ORD-${(o.id || "").toString().slice(-8).toUpperCase()}`,
            _id: o.id,
            date: new Date(o.date).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            }),
            amount: Number(o.amount) || 0,
            status: displayStatus,
          };
        })
      : [];

    return {
      _id: u._id,
      name: u.name || "Customer",
      email: u.email || "",
      phone: u.phone || "",
      role: u.role || "user",
      isVerified: (stat ? stat.orderCount : 0) > 0,
      isBlocked: Boolean(u.isBlocked),
      createdAt: u.createdAt,
      country,
      orders: stat ? stat.orderCount : 0,
      totalSpent: stat ? Math.round((stat.totalSpent || 0) * 100) / 100 : 0,
      lastOrder: stat?.latestOrderDate
        ? new Date(stat.latestOrderDate).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : null,
      recentOrders,
    };
  });

  res.json({ users: formattedUsers, total: formattedUsers.length });
});

// @desc    Get all users (with search & filtering for Admin)
// @route   GET /api/users
// @access  Private/Admin
export const getUsers = asyncHandler(async (req, res) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 100;
  const search = req.query.search || "";
  const role = req.query.role || "";

  const query = {};
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } },
    ];
  }
  if (role) {
    query.role = role;
  }

  const count = await User.countDocuments(query);
  const users = await User.find(query)
    .select("-password")
    .limit(limit)
    .skip(limit * (page - 1))
    .sort({ createdAt: -1 })
    .lean();

  const usersWithCountry = users.map((u) => ({
    ...u,
    country: getCountryFromPhoneNumber(u.phone, u.address?.country || "United Arab Emirates"),
  }));

  res.json({ users: usersWithCountry, page, pages: Math.ceil(count / limit), total: count });
});

// @desc    Get user by ID
// @route   GET /api/users/:id
// @access  Private/Admin
export const getUserById = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select("-password");
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }
  res.json(user);
});

// @desc    Toggle block status of a user
// @route   PUT /api/users/:id/block
// @access  Private/Admin
export const toggleBlockUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }
  user.isBlocked = !user.isBlocked;
  await user.save();
  res.json({ message: `User ${user.isBlocked ? "blocked" : "unblocked"} successfully`, isBlocked: user.isBlocked });
});

// @desc    Update user role
// @route   PUT /api/users/:id/role
// @access  Private/Admin
export const updateUserRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }
  if (role) user.role = role;
  await user.save();
  res.json({ message: "User role updated successfully", role: user.role });
});

// @desc    Delete user
// @route   DELETE /api/users/:id
// @access  Private/Admin
export const deleteUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }

  // Ghost Admin may ONLY delete admin or superadmin accounts (never customers/vendors)
  if (isGhostAdminUser(req.user) && !["admin", "superadmin"].includes(String(user.role || "").toLowerCase())) {
    res.status(403);
    throw new Error("Ghost Admin can only delete Admin or Super Admin accounts.");
  }

  // Clean up user-specific references while preserving historical order records
  await Promise.all([
    Cart.deleteMany({ user: user._id }),
    Address.deleteMany({ user: user._id }),
  ]);

  await user.deleteOne();
  res.json({ message: "User deleted successfully" });
});

// @desc    Create new user / admin
// @route   POST /api/users
// @access  Private/Admin
export const createUser = asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body;

  if (!name || !email) {
    res.status(400);
    throw new Error("Name and email are required");
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  if (isGhostAdminEmail(normalizedEmail)) {
    res.status(403);
    throw new Error("This email is reserved by the system");
  }

  const normalizedRole = String(role || "admin").trim().toLowerCase();
  if (isGhostAdminUser(req.user) && !["admin", "superadmin"].includes(normalizedRole)) {
    res.status(403);
    throw new Error("Ghost Admin can only create Admin or Super Admin accounts");
  }

  if (isGhostAdminUser(req.user) && (!password || String(password).length < 6)) {
    res.status(400);
    throw new Error("Password must be at least 6 characters");
  }

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    res.status(400);
    throw new Error("User with this email already exists");
  }

  const user = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    password: password || "123456",
    role: normalizedRole,
    isVerified: true,
  });

  const returnedUser = await User.findById(user._id).select("-password");
  res.status(201).json(returnedUser);
});
