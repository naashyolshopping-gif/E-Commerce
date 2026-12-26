"use client";
import { Suspense } from "react";
import { ProductsPage } from "../pages/ProductsPage";
import { BrandLoader } from "../components/BrandLoader";

export default function Page() {
  return (
    <Suspense fallback={<BrandLoader message="Loading products..." />}>
      <ProductsPage />
    </Suspense>
  );
}


