"use client";
import { Suspense } from "react";
import { AllProductsPage } from "../pages/AllProductsPage";
import { BrandLoader } from "../components/BrandLoader";

export default function Page() {
  return (
    <Suspense fallback={<BrandLoader message="Loading products..." />}>
      <AllProductsPage />
    </Suspense>
  );
}
