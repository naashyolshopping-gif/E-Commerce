"use client";
import { Suspense } from "react";
import { AllProductsPage } from "../pages/AllProductsPage";

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen p-8 text-center text-muted-foreground">
          Loading all products...
        </div>
      }
    >
      <AllProductsPage />
    </Suspense>
  );
}
