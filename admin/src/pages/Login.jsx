import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff, LogIn } from "lucide-react";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { authAPI, setToken, getToken, clearToken } from "../services/api";
import { toast } from "sonner";

const ALLOWED_ADMIN_ROLES = new Set(["admin", "superadmin", "ghost_admin"]);
const isAuthorizedAdminRole = (role, isGhostAdmin) =>
  Boolean(isGhostAdmin) || ALLOWED_ADMIN_ROLES.has(String(role || "").toLowerCase());

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // If already logged in with an authorized admin account, redirect directly to dashboard
  useEffect(() => {
    const existingToken = getToken();
    if (!existingToken) return;
    try {
      const raw = localStorage.getItem("adminUser");
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && isAuthorizedAdminRole(parsed.role, parsed.isGhostAdmin)) {
        navigate("/dashboard", { replace: true });
      } else {
        clearToken();
        localStorage.removeItem("adminUser");
        localStorage.removeItem("user");
      }
    } catch {
      clearToken();
      localStorage.removeItem("adminUser");
    }
  }, [navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    toast.dismiss();
    if (!email.trim() || !password.trim()) {
      toast.error("Please enter both email/user ID and password");
      return;
    }

    try {
      setLoading(true);
      const res = await authAPI.login(email.trim(), password);

      if (res?.token) {
        const userData = res.user || {
          _id: res._id,
          name: res.name,
          email: res.email,
          role: res.role,
          isGhostAdmin: Boolean(res.isGhostAdmin || res.role === "ghost_admin"),
          avatar: res.avatar,
        };

        if (!isAuthorizedAdminRole(userData.role, userData.isGhostAdmin)) {
          clearToken();
          localStorage.removeItem("adminUser");
          localStorage.removeItem("user");
          toast.error("Access denied. Only Admin or Super Admin accounts can sign in to the Admin Panel.");
          return;
        }

        setToken(res.token);
        localStorage.setItem("adminUser", JSON.stringify(userData));
        toast.dismiss();
        toast.success("Welcome back! Signed in successfully.");
        navigate("/dashboard", { replace: true });
      } else {
        throw new Error(res?.message || "Invalid credentials. Please try again.");
      }
    } catch (err) {
      toast.error(err.message || "Invalid email or password. Please verify your credentials.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-screen flex items-center justify-center bg-[#0F172A] p-4 relative overflow-hidden">
      {/* Subtle background ambient gradients */}
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-[#F7931A]/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-gray-100 p-8 md:p-10 relative z-10 animate-in fade-in zoom-in-95 duration-200">
        {/* Standard Login Form */}
        <div>
          {/* Brand Header */}
          <div className="text-center mb-8">
            <img
              src="/favicon.png"
              alt="NAASHYOL"
              className="w-16 h-16 rounded-full object-cover mb-4 mx-auto shadow-lg shadow-[#F7931A]/30"
            />
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">NAASHYOL Admin</h1>
            <p className="text-sm text-gray-500 mt-1">
              Sign in to access your administrative dashboard
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Email / User ID field */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider block">
                Email Address / User ID
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 size-4 pointer-events-none" />
                <Input
                  type="text"
                  autoComplete="username"
                  required
                  placeholder="Enter your email or user ID"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-10 h-11 bg-gray-50/50 border-gray-200 focus:bg-white rounded-xl text-sm"
                />
              </div>
            </div>

            {/* Password field */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider block">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 size-4 pointer-events-none" />
                <Input
                  type={showPassword ? "text" : "password"}
                  required
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10 pr-10 h-11 bg-gray-50/50 border-gray-200 focus:bg-white rounded-xl text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Sign In Button */}
            <Button
              type="submit"
              disabled={loading}
              className="w-full h-11 bg-[#F7931A] hover:bg-[#E8850F] active:bg-[#D9790E] text-white font-semibold rounded-xl text-sm shadow-md shadow-[#F7931A]/20 transition-colors border-0"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <span className="size-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Signing in...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <LogIn size={16} />
                  Sign In to Admin
                </span>
              )}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
