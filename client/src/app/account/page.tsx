"use client";

import { Suspense } from "react";
import { AccountPage } from "../pages/AccountPage";

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen pt-28 pb-12 flex items-center justify-center">
          <div className="text-center text-muted-foreground font-semibold">
            Loading account...
          </div>
        </div>
      }
    >
      <AccountPage />
    </Suspense>
  );
}
