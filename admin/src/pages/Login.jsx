import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff, LogIn, ShieldCheck, ArrowLeft } from "lucide-react";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { authAPI, setToken, getToken } from "../services/api";
import { toast } from "sonner";

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // 2FA state
  const [requires2FA, setRequires2FA] = useState(false);
  const [twoFACode, setTwoFACode] = useState("");
  const [previewCode, setPreviewCode] = useState("");
  const [verifying2FA, setVerifying2FA] = useState(false);

  // If already logged in, redirect directly to dashboard
  useEffect(() => {
    if (getToken()) {
      navigate("/dashboard", { replace: true });
    }
  }, [navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      toast.error("Please enter both email and password");
      return;
    }

    try {
      setLoading(true);
      const res = await authAPI.login(email.trim(), password);

      if (res?.requires2FA) {
        setRequires2FA(true);
        if (res.previewCode) setPreviewCode(res.previewCode);
        toast.info(res.message || "2FA verification required. Please enter the 6-digit code.");
        return;
      }

      if (res?.token) {
        setToken(res.token);
        if (res.user) {
          localStorage.setItem("adminUser", JSON.stringify(res.user));
        }
        toast.success("Welcome back! Signed in successfully.");
        navigate("/dashboard", { replace: true });
      } else {
        throw new Error(res?.message || "Invalid credentials. Please try again.");
      }
    } catch (err) {
      toast.error(err.message || "Failed to sign in. Please verify your credentials.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2FA = async (e) => {
    e.preventDefault();
    const cleanCode = twoFACode.trim();
    if (!cleanCode || cleanCode.length < 4) {
      toast.error("Please enter the verification code");
      return;
    }

    try {
      setVerifying2FA(true);
      const res = await authAPI.verify2FA(email.trim(), cleanCode);

      if (res?.token) {
        setToken(res.token);
        const userData = { _id: res._id, name: res.name, email: res.email, role: res.role, avatar: res.avatar };
        localStorage.setItem("adminUser", JSON.stringify(userData));
        toast.success("2FA verified! Signed in successfully.");
        navigate("/dashboard", { replace: true });
      } else {
        throw new Error(res?.message || "Invalid verification code");
      }
    } catch (err) {
      toast.error(err.message || "Verification failed. Please check the code.");
    } finally {
      setVerifying2FA(false);
    }
  };

  return (
    <div className="min-h-screen w-screen flex items-center justify-center bg-[#0F172A] p-4 relative overflow-hidden">
      {/* Subtle background ambient gradients */}
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-[#F7931A]/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-gray-100 p-8 md:p-10 relative z-10 animate-in fade-in zoom-in-95 duration-200">
        {requires2FA ? (
          /* 2FA Verification Form */
          <div>
            <div className="text-center mb-6">
              <div className="inline-flex items-center justify-center w-14 h-14 bg-orange-100 text-[#F7931A] rounded-2xl mb-4 shadow-md">
                <ShieldCheck className="size-8" />
              </div>
              <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Two-Factor Authentication</h1>
              <p className="text-sm text-gray-500 mt-1">
                Enter the 6-digit security verification code for <strong className="text-gray-700">{email}</strong>
              </p>
              {previewCode && (
                <div className="mt-2 text-xs bg-orange-50 border border-orange-200 text-orange-700 px-3 py-1 rounded-lg inline-block">
                  Development code: <span className="font-mono font-bold tracking-widest">{previewCode}</span>
                </div>
              )}
            </div>

            <form onSubmit={handleVerify2FA} className="space-y-5">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider block text-center">
                  Verification Code
                </label>
                <Input
                  type="text"
                  maxLength={6}
                  autoFocus
                  required
                  placeholder="000000"
                  value={twoFACode}
                  onChange={(e) => setTwoFACode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="h-14 text-center font-mono text-2xl font-black tracking-[0.5em] bg-gray-50 border-gray-200 rounded-xl"
                />
              </div>

              <Button
                type="submit"
                disabled={verifying2FA || !twoFACode.trim()}
                className="w-full h-11 bg-[#F7931A] hover:bg-[#E8850F] active:bg-[#D9790E] text-white font-semibold rounded-xl text-sm shadow-md shadow-[#F7931A]/20 transition-colors border-0"
              >
                {verifying2FA ? (
                  <span className="flex items-center gap-2">
                    <span className="size-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Verifying 2FA...
                  </span>
                ) : (
                  "Verify & Complete Sign In"
                )}
              </Button>

              <button
                type="button"
                onClick={() => {
                  setRequires2FA(false);
                  setTwoFACode("");
                }}
                className="w-full text-center text-xs text-gray-500 hover:text-gray-800 font-semibold flex items-center justify-center gap-1.5 pt-2 cursor-pointer"
              >
                <ArrowLeft className="size-3.5" /> Back to email & password
              </button>
            </form>
          </div>
        ) : (
          /* Standard Login Form */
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
              {/* Email field */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider block">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 size-4 pointer-events-none" />
                  <Input
                    type="email"
                    required
                    placeholder="Enter your email address"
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
        )}
      </div>
    </div>
  );
}
