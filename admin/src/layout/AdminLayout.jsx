import { useState, useEffect } from "react";
import { Outlet, Link, useLocation, useNavigate, Navigate } from "react-router-dom";

import { Menu, X, ChevronDown, Settings, LogOut } from "lucide-react";
import { menuItems } from "../config/menuItems";
import { Button } from "../components/ui/button";
import { Avatar, AvatarFallback } from "../components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { NotificationDropdown } from "../components/NotificationDropdown";
import { AdminSearchBar } from "../components/AdminSearchBar";
import { getToken, clearToken, authAPI, prefetchAdminRoute, prefetchCoreAdminData } from "../services/api";
import { toast } from "sonner";

const ALLOWED_ADMIN_ROLES = new Set(["admin", "superadmin", "ghost_admin"]);
const isAuthorizedAdminUser = (u) =>
  Boolean(u && (ALLOWED_ADMIN_ROLES.has(String(u.role || "").toLowerCase()) || u.isGhostAdmin === true));

export function AdminLayout() {
  const token = getToken();

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const cached = localStorage.getItem("adminUser") || localStorage.getItem("user");
      return cached ? JSON.parse(cached) : null;
    } catch (_) {
      return null;
    }
  });

  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!token) return;
    let prefetchTimer = null;
    authAPI.getMe()
      .then((res) => {
        const u = res?.user || res?.data || res;
        if (!isAuthorizedAdminUser(u)) {
          clearToken();
          localStorage.removeItem("adminUser");
          localStorage.removeItem("user");
          toast.error("Access denied. Only Admin or Super Admin accounts can access the Admin Panel.");
          navigate("/login", { replace: true });
          return;
        }
        if (u && u.name) {
          setCurrentUser(u);
          localStorage.setItem("adminUser", JSON.stringify(u));
        }
        // Gently warm core shared admin lookups in the background after initial paint
        prefetchTimer = setTimeout(() => {
          prefetchCoreAdminData();
        }, 400);
      })
      .catch((err) => {
        if (err?.status === 401 || err?.status === 403) {
          clearToken();
          localStorage.removeItem("adminUser");
          localStorage.removeItem("user");
          navigate("/login", { replace: true });
        }
      });
    return () => {
      if (prefetchTimer) clearTimeout(prefetchTimer);
    };
  }, [token, navigate]);

  if (!token || (currentUser && !isAuthorizedAdminUser(currentUser))) {
    if (currentUser && !isAuthorizedAdminUser(currentUser)) {
      clearToken();
      localStorage.removeItem("adminUser");
      localStorage.removeItem("user");
    }
    return <Navigate to="/login" replace />;
  }

  const isGhostAdmin =
    currentUser?.role === "ghost_admin" || Boolean(currentUser?.isGhostAdmin);

  const initials = currentUser?.name
    ? currentUser.name
      .split(" ")
      .map((w) => w[0])
      .join("")
      .toUpperCase()
      .slice(0, 2)
    : "AD";

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#F8FAFC]">

      {/* Sidebar */}
      <aside
        className={`${sidebarOpen ? "w-60" : "w-20"
          } bg-[#111111] text-white transition-all duration-300 fixed inset-y-0 z-30 flex h-screen min-h-0 flex-col`}
      >

        {/* Logo */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-[#1F2937] shrink-0">
          {sidebarOpen ? (
            <Link to="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
              <img
                src="/logo.png"
                alt="NAASHYOL"
                className="h-8 max-w-[140px] w-auto object-contain brightness-0 invert shrink-0"
              />
            </Link>
          ) : (
            <Link to="/dashboard" className="flex items-center justify-center w-full">
              <img
                src="/logo.png"
                alt="NAASHYOL"
                className="h-8 w-auto max-w-[36px] object-contain brightness-0 invert shrink-0"
              />
            </Link>
          )}

          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-1 hover:bg-[#1f2937] rounded-lg transition-colors">
            {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {/* Navigation */}
        <nav className="mt-4 min-h-0 flex-1 space-y-1 overflow-x-hidden overflow-y-auto px-2 pb-6 sidebar-scrollbar">
          {menuItems
            .filter((item) => {
              if (item.path === "/admin-users") {
                return currentUser?.role === "superadmin" || isGhostAdmin;
              }
              return true;
            })
            .map((item) => {
            const isActive = location.pathname === item.path;

            return (
              <Link
                key={item.path}
                to={item.path}
                onMouseEnter={() => prefetchAdminRoute(item.path)}
                onFocus={() => prefetchAdminRoute(item.path)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition ${isActive
                    ? "bg-[#F7931A]"
                    : "text-gray-300 hover:bg-[#1F2937]"
                  }`}
              >
                <item.icon size={20} />
                {sidebarOpen && <span className="text-sm">{item.label}</span>}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Main Area */}
      <div
        className={`flex-1 flex flex-col h-full min-w-0 overflow-hidden transition-all duration-300 ${sidebarOpen ? "ml-60" : "ml-20"
          }`}
      >

        {/* Header */}
        <header className="h-16 bg-white border-b flex items-center justify-between px-6 shrink-0 z-20">
          <AdminSearchBar />

          <div className="flex items-center gap-5">

            <NotificationDropdown />

            {/* Admin User Profile with Dropdown */}
            <DropdownMenu open={isUserMenuOpen} onOpenChange={setIsUserMenuOpen}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-3 border-l pl-4 cursor-pointer focus:outline-none select-none text-left"
                  aria-expanded={isUserMenuOpen}
                  aria-haspopup="menu"
                >
                  <Avatar>
                    <AvatarFallback className="bg-[#F7931A] text-white font-semibold">
                      {initials}
                    </AvatarFallback>
                  </Avatar>

                  <div className="hidden md:block">
                    <p className="text-sm font-medium text-gray-900">
                      {currentUser?.name || "Admin User"}
                    </p>
                    <p className="text-xs text-gray-500">
                      {isGhostAdmin
                        ? "Ghost Admin (View Only)"
                        : currentUser?.role === "superadmin"
                        ? "Super Admin"
                        : currentUser?.role === "admin"
                        ? "Admin"
                        : currentUser?.role || "Admin"}
                    </p>
                  </div>

                  <ChevronDown
                    size={16}
                    className={`text-gray-500 transition-transform duration-200 ${isUserMenuOpen ? "rotate-180" : ""
                      }`}
                  />
                </button>
              </DropdownMenuTrigger>

              <DropdownMenuContent
                align="end"
                className="w-56 p-1.5 mt-2 bg-white rounded-xl border border-gray-200 shadow-lg z-50 animate-in fade-in-50 zoom-in-95 duration-100"
                sideOffset={8}
              >
                {/* User Details Header */}
                <div className="px-3 py-2.5 border-b border-gray-100 mb-1">
                  <p className="text-sm font-semibold text-gray-900 leading-none">
                    {currentUser?.name || "Admin User"}
                  </p>
                  <p className="text-xs text-gray-500 mt-1 truncate">
                    {currentUser?.email || "admin@naashyol.com"}
                  </p>
                </div>

                {/* Settings Item */}
                <DropdownMenuItem
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    navigate("/settings");
                  }}
                  className="flex items-center gap-2.5 px-3 py-2 text-sm text-gray-700 rounded-lg hover:bg-gray-100 cursor-pointer font-medium transition-colors"
                >
                  <Settings size={16} className="text-gray-500" />
                  <span>Settings</span>
                </DropdownMenuItem>

                {/* Logout Item */}
                <DropdownMenuItem
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    setIsLogoutModalOpen(true);
                  }}
                  className="flex items-center gap-2.5 px-3 py-2 text-sm text-red-600 rounded-lg hover:bg-red-50 cursor-pointer font-medium transition-colors"
                >
                  <LogOut size={16} className="text-red-500" />
                  <span>Logout</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Ghost Admin View-Only Notice Bar */}
        {isGhostAdmin && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 py-2 flex items-center justify-between gap-3 flex-wrap shrink-0">
            <p className="text-xs font-medium text-amber-900 m-0">
              <span className="font-bold">Ghost Admin Mode (View Only):</span> You can view all admin panel sections, and create or delete Admin / Super Admin accounts. Editing other data is disabled.
            </p>
            {location.pathname !== "/admin-users" && (
              <Link
                to="/admin-users"
                className="text-xs font-semibold px-3 py-1 rounded-lg bg-[#F7931A] hover:bg-[#e58512] text-white transition-colors shrink-0"
              >
                Create Admin Account
              </Link>
            )}
          </div>
        )}

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-6 min-h-0">
          <Outlet />
        </main>
      </div>

      {/* Logout Confirmation Modal */}
      {isLogoutModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          onClick={() => setIsLogoutModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-gray-100 p-6 max-w-sm w-full mx-auto animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-title"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="size-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <LogOut size={20} />
              </div>
              <div>
                <h3 id="logout-title" className="text-base font-bold text-gray-900">
                  Are you sure you want to logout?
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  You will be signed out of the Admin Panel.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 mt-6">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsLogoutModalOpen(false)}
                className="text-gray-700 hover:bg-gray-100 rounded-xl"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  clearToken();
                  localStorage.removeItem("adminUser");
                  localStorage.removeItem("user");
                  sessionStorage.clear();
                  setIsLogoutModalOpen(false);
                  toast.success("Logged out successfully");
                  navigate("/login", { replace: true });
                }}
                className="bg-red-600 hover:bg-red-700 text-white rounded-xl border-0"
              >
                Logout
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}