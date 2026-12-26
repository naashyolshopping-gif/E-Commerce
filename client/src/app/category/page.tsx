"use client";
import { Suspense } from "react";
import { CategoryPage } from "../pages/CategoryPage";
import { BrandLoader } from "../components/BrandLoader";

export default function Page() {
  return (
    <Suspense fallback={<BrandLoader message="Loading category..." />}>
      <CategoryPage />
    </Suspense>
  );
}


