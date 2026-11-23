import React, { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import {
  MoreVertical,
  Search,
  X,
  Eye,
  Edit,
  Shield,
  Trash2,
} from "lucide-react";

import { customersAPI } from "../services/api";


export default function AdminUsers() {
  const [showModal, setShowModal] = useState(false);
  const [require2FA, setRequire2FA] = useState(false);
  const [openDropdown, setOpenDropdown] = useState(null);
  const [selectedAdmin, setSelectedAdmin] = useState(null);
  const [adminList, setAdminList] = useState([]);
  const [recentActivity, setRecentActivity] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    role: "Admin",
    password: "",
  });
  const dropdownRefs = useRef({});

  const toggleDropdown = (index) => {
    setOpenDropdown(openDropdown === index ? null : index);
  };

  const loadAdmins = () => {
    customersAPI.getAll()
      .then((res) => {
        const data = res.users || res || [];
        if (Array.isArray(data)) {
          const adminsOnly = data.filter((u) => u.role === "admin" || u.role === "superadmin").map((u) => ({
            id: u._id,
            _id: u._id,
            name: u.name || "Admin User",
            email: u.email,
            role: u.role === "superadmin" ? "Super Admin" : "Admin",
            status: u.isBlocked ? "blocked" : "active",
            twoFA: true,
            lastActive: u.updatedAt ? new Date(u.updatedAt).toLocaleDateString() : "Recently",
            initials: (u.name || "AD").slice(0, 2).toUpperCase(),
          }));
          setAdminList(adminsOnly);
        }
      })
      .catch((err) => console.error("Admin users fetch error:", err));
  };

  useEffect(() => {
    loadAdmins();
  }, []);

  const handleDeleteAdmin = async (id) => {
    try {
      await customersAPI.delete(id);
      toast.success("Admin removed successfully");
      loadAdmins();
    } catch (err) {
      toast.error("Failed to remove admin: " + err.message);
    }
  };

  const handleCreateAdmin = async () => {
    if (!formData.name || !formData.email) {
      toast.error("Name and email are required");
      return;
    }
    try {
      const roleToSave = formData.role === "Super Admin" ? "superadmin" : "admin";
      await customersAPI.create({
        name: formData.name,
        email: formData.email,
        password: formData.password || "123456",
        role: roleToSave,
      });
      setShowModal(false);
      setFormData({ name: "", email: "", role: "Admin", password: "" });
      toast.success("Admin user created successfully!");
      loadAdmins();
    } catch (err) {
      toast.error("Failed to create admin: " + err.message);
    }
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e) {
      const openRef = dropdownRefs.current[openDropdown];
      if (openRef && !openRef.contains(e.target)) {
        setOpenDropdown(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [openDropdown]);

  const filteredAdmins = adminList.filter(
    (a) =>
      a.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const currentUser = (() => {
    try {
      const cached = localStorage.getItem("adminUser") || localStorage.getItem("user");
      return cached ? JSON.parse(cached) : null;
    } catch (_) {
      return null;
    }
  })();

  const isSuperAdmin = currentUser?.role === "superadmin";

  const superAdminsCount = adminList.filter((a) => a.role === "Super Admin").length;

  if (!isSuperAdmin) {
    return (
      <div className="bg-gray-100 min-h-screen p-8 flex items-center justify-center">
        <div className="bg-white border border-gray-200 rounded-2xl p-8 max-w-md w-full text-center shadow-sm">
          <div className="w-14 h-14 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
            ✕
          </div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">Access Denied</h2>
          <p className="text-gray-600 text-sm mb-6">
            Only Super Administrators have permission to view and manage Admin Users.
          </p>
          <a
            href="/dashboard"
            className="inline-block bg-orange-500 hover:bg-orange-600 text-white font-semibold px-6 py-2.5 rounded-xl transition-colors text-sm"
          >
            Back to Dashboard
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gray-100 min-h-screen p-4 md:p-8">

      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-800">Admin Users</h1>
          <p className="text-gray-500 text-sm mt-1">Manage administrator accounts and permissions</p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="bg-orange-500 hover:bg-orange-600 text-white px-6 py-2.5 rounded-lg font-medium shadow-sm transition w-full sm:w-auto"
        >
          + Add Admin
        </button>
      </div>

      {/* STATS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard title="Total Admins" value={adminList.length} />
        <StatCard title="Active Now" value={adminList.length} />
        <StatCard title="With 2FA" value={adminList.length} />
        <StatCard title="Super Admins" value={superAdminsCount} />
      </div>

      {/* TABLE — desktop, hidden on mobile */}
      <div className="bg-white rounded-2xl shadow-sm p-6 mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <h2 className="text-lg font-semibold text-gray-800">Administrator Accounts</h2>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search admins..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-orange-400"
            />
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-gray-500 border-b">
                <th className="py-3 text-left">User</th>
                <th className="text-left">Role</th>
                <th className="text-left">Status</th>
                <th className="text-left">2FA</th>
                <th className="text-left">Last Active</th>
                <th className="text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredAdmins.map((admin, index) => (
                <tr key={index} className="border-b last:border-none hover:bg-gray-50 transition">
                  <td className="py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-orange-500 text-white flex items-center justify-center rounded-full text-sm font-semibold flex-shrink-0">
                        {admin.initials}
                      </div>
                      <div>
                        <p className="font-medium text-gray-800">{admin.name}</p>
                        <p className="text-gray-400 text-xs">{admin.email}</p>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="bg-gray-200 text-gray-700 px-3 py-1 rounded-full text-xs">{admin.role}</span>
                  </td>
                  <td>
                    <span className={`px-3 py-1 rounded-full text-xs ${admin.status === "active" ? "bg-green-100 text-green-600" : "bg-gray-200 text-gray-500"}`}>
                      {admin.status}
                    </span>
                  </td>
                  <td>
                    <span className={`px-3 py-1 rounded-full text-xs ${admin.twoFA ? "bg-green-100 text-green-600" : "bg-gray-200 text-gray-500"}`}>
                      {admin.twoFA ? "Enabled" : "Disabled"}
                    </span>
                  </td>
                  <td className="text-gray-500">{admin.lastActive}</td>
                  <td className="relative">
                    <div ref={(el) => (dropdownRefs.current[index] = el)}>
                      <button
                        onClick={() => toggleDropdown(index)}
                        className="p-2 rounded-full hover:bg-gray-200"
                      >
                        <MoreVertical className="w-4 h-4 text-gray-400" />
                      </button>
                      {openDropdown === index && (
                        <div className="absolute right-0 mt-2 w-48 bg-white border rounded-xl shadow-lg z-50">
                          <button onClick={() => { setSelectedAdmin(admin); setOpenDropdown(null); }} className="flex items-center gap-2 px-4 py-2 hover:bg-gray-100 w-full text-left text-sm">
                            <Eye size={14} /> View Details
                          </button>
                          <button onClick={() => handleDeleteAdmin(admin._id)} className="flex items-center gap-2 px-4 py-2 hover:bg-red-50 text-red-600 w-full text-left text-sm">
                            <Trash2 size={14} /> Remove Admin
                          </button>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredAdmins.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-gray-400">
                    No admin users found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards — shown only on small screens */}
        <div className="md:hidden space-y-4">
          {filteredAdmins.map((admin, index) => (
            <div key={index} className="border border-gray-100 rounded-xl p-4 bg-gray-50">
              {/* Top row: avatar + name + actions */}
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-orange-500 text-white flex items-center justify-center rounded-full text-sm font-semibold flex-shrink-0">
                    {admin.initials}
                  </div>
                  <div>
                    <p className="font-semibold text-gray-800 text-sm">{admin.name}</p>
                    <p className="text-gray-400 text-xs">{admin.email}</p>
                  </div>
                </div>
                <div className="relative" ref={(el) => (dropdownRefs.current[`m-${index}`] = el)}>
                  <button
                    onClick={() => toggleDropdown(`m-${index}`)}
                    className="p-2 rounded-full hover:bg-gray-200"
                  >
                    <MoreVertical className="w-4 h-4 text-gray-400" />
                  </button>
                  {openDropdown === `m-${index}` && (
                    <div className="absolute right-0 mt-2 w-48 bg-white border rounded-xl shadow-lg z-50">
                      <button onClick={() => { setSelectedAdmin(admin); setOpenDropdown(null); }} className="flex items-center gap-2 px-4 py-2 hover:bg-gray-100 w-full text-left text-sm">
                        <Eye size={14} /> View Details
                      </button>
                      <button onClick={() => handleDeleteAdmin(admin._id)} className="flex items-center gap-2 px-4 py-2 hover:bg-red-50 text-red-600 w-full text-left text-sm">
                        <Trash2 size={14} /> Remove Admin
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Info rows */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <p className="text-gray-400 mb-1">Role</p>
                  <span className="bg-gray-200 text-gray-700 px-2 py-0.5 rounded-full">{admin.role}</span>
                </div>
                <div>
                  <p className="text-gray-400 mb-1">Status</p>
                  <span className={`px-2 py-0.5 rounded-full ${admin.status === "active" ? "bg-green-100 text-green-600" : "bg-gray-200 text-gray-500"}`}>
                    {admin.status}
                  </span>
                </div>
                <div>
                  <p className="text-gray-400 mb-1">2FA</p>
                  <span className={`px-2 py-0.5 rounded-full ${admin.twoFA ? "bg-green-100 text-green-600" : "bg-gray-200 text-gray-500"}`}>
                    {admin.twoFA ? "Enabled" : "Disabled"}
                  </span>
                </div>
                <div>
                  <p className="text-gray-400 mb-1">Last Active</p>
                  <p className="text-gray-600">{admin.lastActive}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* RECENT ACTIVITY */}
      <div className="bg-white rounded-2xl shadow-sm p-6">
        <h2 className="text-lg font-semibold text-gray-800 mb-6">Recent Activity</h2>
        <div className="space-y-4">
          {recentActivity.length === 0 ? (
            <p className="text-sm text-gray-400">No recent activity logged.</p>
          ) : (
            recentActivity.map((item, index) => (
              <div key={index} className="flex items-start gap-4 bg-gray-50 p-4 rounded-lg">
                <div className="w-9 h-9 bg-gray-200 flex items-center justify-center rounded-full text-sm font-semibold text-gray-600 flex-shrink-0">
                  {item.initials}
                </div>
                <div>
                  <p className="text-sm text-gray-800">
                    <span className="font-medium">{item.name}</span> {item.action}
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">{item.time}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* ADD ADMIN MODAL */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
          onClick={() => setShowModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-xl rounded-2xl shadow-xl p-6 md:p-8 relative max-h-[90vh] overflow-y-auto"
          >
            <button
              onClick={() => setShowModal(false)}
              className="absolute top-5 right-5 text-gray-400 hover:text-gray-600"
            >
              <X size={20} />
            </button>

            <h2 className="text-xl md:text-2xl font-semibold text-gray-800">Add New Admin User</h2>
            <p className="text-gray-500 text-sm mt-1 mb-6">Create a new administrator account with specific permissions</p>

            <div className="space-y-5">
              <div>
                <label className="block text-sm font-medium mb-1">Full Name</label>
                <input
                  type="text"
                  placeholder="Enter full name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-4 py-2.5 border border-orange-400 rounded-lg focus:ring-2 focus:ring-orange-400 outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Email Address</label>
                <input
                  type="email"
                  placeholder="Enter email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-400 outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Role</label>
                <select
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-400 outline-none"
                >
                  <option value="Admin">Admin</option>
                  <option value="Super Admin">Super Admin</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Temporary Password</label>
                <input
                  type="password"
                  placeholder="Enter password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-400 outline-none"
                />
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-sm">Require 2FA</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={require2FA}
                  onClick={() => setRequire2FA(!require2FA)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    require2FA ? "bg-orange-500 shadow-sm" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                      require2FA ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row justify-end gap-3 mt-8">
              <button onClick={() => setShowModal(false)} className="w-full sm:w-auto px-5 py-2.5 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-100">
                Cancel
              </button>
              <button
                onClick={handleCreateAdmin}
                className="w-full sm:w-auto px-6 py-2.5 rounded-lg bg-orange-500 text-white hover:bg-orange-600"
              >
                Create Admin
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW DETAILS MODAL */}
      {selectedAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setSelectedAdmin(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-lg rounded-2xl shadow-xl p-6 md:p-8 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between mb-6">
              <div>
                <h2 className="text-xl font-semibold text-gray-900">Admin Details</h2>
                <p className="text-sm text-gray-500 mt-1">View and manage admin user information</p>
              </div>
              <button onClick={() => setSelectedAdmin(null)} className="text-gray-400 hover:text-gray-600 text-2xl font-light leading-none">×</button>
            </div>

            <div className="space-y-5">
              {[
                { label: "Name", value: selectedAdmin.name },
                { label: "Email", value: selectedAdmin.email },
                { label: "Role", value: selectedAdmin.role },
                { label: "Status", value: selectedAdmin.status },
                { label: "Permissions", value: selectedAdmin.permissions ?? "all" },
              ].map(({ label, value }) => (
                <div key={label}>
                  <p className="text-sm font-semibold text-gray-900">{label}</p>
                  <p className="text-sm text-gray-500 mt-0.5">{value}</p>
                </div>
              ))}
            </div>

            <div className="mt-8 flex justify-end">
              <button onClick={() => setSelectedAdmin(null)} className="w-full sm:w-auto px-5 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ title, value }) {
  return (
    <div className="bg-white p-4 md:p-6 rounded-2xl shadow-sm">
      <p className="text-gray-500 text-xs md:text-sm">{title}</p>
      <h3 className="text-xl md:text-2xl font-bold text-gray-800 mt-2">{value}</h3>
    </div>
  );
}