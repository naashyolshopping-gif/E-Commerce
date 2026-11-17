"use client";

import { useEffect, Suspense } from "react";
import { useRouter } from "next/navigation";
import { CouponsReferralsPage } from "../pages/CouponsReferralsPage";

function CouponsRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/account?tab=rewards");
  }, [router]);

  return <CouponsReferralsPage />;
}

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen pt-28 pb-12 flex items-center justify-center">
          <div className="text-center text-muted-foreground font-semibold">
            Loading coupons...
          </div>
        </div>
      }
    >
      <CouponsRedirect />
    </Suspense>
  );
}
