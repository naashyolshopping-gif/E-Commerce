import { Component, lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { adminQueryClient } from "./lib/queryClient";
import { AdminLayout } from "./layout/AdminLayout";
import Login from "./pages/Login";
import { SocketProvider } from "./context/SocketContext";
import { Toaster } from "./components/ui/sonner";

// Route-level code splitting: load each admin page chunk on demand
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Products = lazy(() => import("./pages/Products"));
const Payments = lazy(() => import("./pages/Payments"));
const Customers = lazy(() => import("./pages/Customers"));
const Reports = lazy(() => import("./pages/Reports"));
const Reviews = lazy(() => import("./pages/Reviews"));
const Marketing = lazy(() => import("./pages/Marketing"));
const Orders = lazy(() => import("./pages/Orders"));
const Returns = lazy(() => import("./pages/Returns"));
const Settings = lazy(() => import("./pages/Settings"));
const VendorDashboard = lazy(() => import("./pages/Vendors"));
const VendorDetail = lazy(() => import("./pages/VendorDetail"));
const Warehouses = lazy(() => import("./pages/Warehouses"));
const AdminUsers = lazy(() => import("./pages/Adminusers"));
const Cms = lazy(() => import("./pages/Cms"));
const Support = lazy(() => import("./pages/Support"));
const DeliveryStatus = lazy(() => import("./pages/Deliverystatus"));
const Shipping = lazy(() => import("./pages/Shipping"));
const ReferralSystem = lazy(() => import("./pages/Referralsystem"));
const Categories = lazy(() => import("./pages/Categories"));
const Inventory = lazy(() => import("./pages/Inventory"));
const Coupons = lazy(() => import("./pages/Coupons"));
const Referrers = lazy(() => import("./pages/Referrers"));
const NewsletterSubscribers = lazy(() => import("./pages/NewsletterSubscribers"));
const TopOffers = lazy(() => import("./pages/TopOffers"));

class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error?.message || "Unexpected page error" };
  }
  componentDidCatch(error, info) {
    console.error("Admin route render error:", error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] p-6 text-center">
          <div className="bg-white border border-red-200 rounded-2xl p-6 max-w-md shadow-sm">
            <h2 className="text-base font-bold text-red-700 mb-2">Something went wrong loading this page</h2>
            <p className="text-xs text-gray-600 mb-4 break-words">{this.state.errorMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-[#F7931A] text-white text-sm font-semibold cursor-pointer border-0"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[50vh]">
      <div className="flex items-center gap-3 text-sm text-gray-500">
        <div className="h-5 w-5 rounded-full border-2 border-[#F7931A] border-t-transparent animate-spin" />
        <span>Loading...</span>
      </div>
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={adminQueryClient}>
      <BrowserRouter>
        <Toaster position="top-right" richColors />
        <SocketProvider>
        <RouteErrorBoundary>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<Navigate to="/dashboard" />} />

          <Route element={<AdminLayout />}>
            <Route path="/dashboard" element={<Suspense fallback={<PageLoader />}><Dashboard /></Suspense>} />
            <Route path="/products" element={<Suspense fallback={<PageLoader />}><Products /></Suspense>} />
            <Route path="/payments" element={<Suspense fallback={<PageLoader />}><Payments /></Suspense>} />
            <Route path="/customers" element={<Suspense fallback={<PageLoader />}><Customers /></Suspense>} />
            <Route path="/reports" element={<Suspense fallback={<PageLoader />}><Reports /></Suspense>} />
            <Route path="/reviews" element={<Suspense fallback={<PageLoader />}><Reviews /></Suspense>} />
            <Route path="/marketing" element={<Suspense fallback={<PageLoader />}><Marketing /></Suspense>} />
            <Route path="/orders" element={<Suspense fallback={<PageLoader />}><Orders /></Suspense>} />
            <Route path="/orders/:id" element={<Navigate to="/orders" replace />} />
            <Route path="/returns" element={<Suspense fallback={<PageLoader />}><Returns /></Suspense>} />
            <Route path="/settings" element={<Suspense fallback={<PageLoader />}><Settings /></Suspense>} />
            <Route path="/vendors" element={<Suspense fallback={<PageLoader />}><VendorDashboard /></Suspense>} />
            <Route path="/vendors/:id" element={<Suspense fallback={<PageLoader />}><VendorDetail /></Suspense>} />
            <Route path="/vendors/:id/purchase-history" element={<Suspense fallback={<PageLoader />}><VendorDetail initialTab="purchase-history" /></Suspense>} />
            <Route path="/vendorsdetails/:id" element={<Suspense fallback={<PageLoader />}><VendorDetail /></Suspense>} />
            <Route path="/vendorsdetails/:id/payments" element={<Suspense fallback={<PageLoader />}><VendorDetail initialTab="payments" /></Suspense>} />
            <Route path="/vendorsdetails/:id/purchase-history" element={<Suspense fallback={<PageLoader />}><VendorDetail initialTab="purchase-history" /></Suspense>} />
            <Route path="/warehouses" element={<Suspense fallback={<PageLoader />}><Warehouses /></Suspense>} />
            <Route path="/admin-users" element={<Suspense fallback={<PageLoader />}><AdminUsers /></Suspense>} />
            <Route path="/cms" element={<Suspense fallback={<PageLoader />}><Cms /></Suspense>} />
            <Route path="/top-offers" element={<Suspense fallback={<PageLoader />}><TopOffers /></Suspense>} />
            <Route path="/delivery" element={<Suspense fallback={<PageLoader />}><DeliveryStatus /></Suspense>} />
            <Route path="/shipping" element={<Suspense fallback={<PageLoader />}><Shipping /></Suspense>} />
            <Route path="/referrals" element={<Suspense fallback={<PageLoader />}><ReferralSystem /></Suspense>} />
            <Route path="/support" element={<Suspense fallback={<PageLoader />}><Support /></Suspense>} />
            <Route path="/categories" element={<Suspense fallback={<PageLoader />}><Categories /></Suspense>} />
            <Route path="/inventory" element={<Suspense fallback={<PageLoader />}><Inventory /></Suspense>} />
            <Route path="/coupons" element={<Suspense fallback={<PageLoader />}><Coupons /></Suspense>} />
            <Route path="/referrers" element={<Suspense fallback={<PageLoader />}><Referrers /></Suspense>} />
            <Route path="/newsletter-subscribers" element={<Suspense fallback={<PageLoader />}><NewsletterSubscribers /></Suspense>} />
          </Route>
        </Routes>
        </RouteErrorBoundary>
      </SocketProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
