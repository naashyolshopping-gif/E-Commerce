"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./ui/button";

interface PaginationProps {
  currentPage: number;
  totalItems: number;
  itemsPerPage: number;
  onPageChange: (page: number) => void;
  itemLabel?: string;
}

export function Pagination({
  currentPage,
  totalItems,
  itemsPerPage,
  onPageChange,
  itemLabel = "products",
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  if (totalItems === 0 || totalPages <= 1) return null;

  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = (safePage - 1) * itemsPerPage + 1;
  const endItem = Math.min(safePage * itemsPerPage, totalItems);

  const getPageNumbers = (): Array<number | "ellipsis"> => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: Array<number | "ellipsis"> = [1];
    if (safePage > 3) pages.push("ellipsis");

    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let p = start; p <= end; p++) {
      pages.push(p);
    }

    if (safePage < totalPages - 2) pages.push("ellipsis");
    pages.push(totalPages);
    return pages;
  };

  const handleSelect = (page: number) => {
    if (page < 1 || page > totalPages || page === safePage) return;
    onPageChange(page);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <div className="mt-10 pt-6 border-t border-border/70 flex flex-col sm:flex-row items-center justify-between gap-4">
      <p className="text-sm text-muted-foreground font-medium">
        Showing <span className="font-bold text-foreground">{startItem}–{endItem}</span> of{" "}
        <span className="font-bold text-foreground">{totalItems}</span> {itemLabel}
      </p>

      <nav className="flex items-center gap-1.5 flex-wrap justify-center" aria-label="Pagination">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={safePage <= 1}
          onClick={() => handleSelect(safePage - 1)}
          className="h-9 px-3 rounded-xl border-border bg-card hover:bg-muted text-sm font-semibold disabled:opacity-40 cursor-pointer"
        >
          <ChevronLeft className="size-4 mr-1" />
          Prev
        </Button>

        {getPageNumbers().map((entry, idx) =>
          entry === "ellipsis" ? (
            <span
              key={`ellipsis-${idx}`}
              className="px-2 text-muted-foreground select-none text-sm font-semibold"
            >
              …
            </span>
          ) : (
            <Button
              key={entry}
              type="button"
              variant={entry === safePage ? "default" : "outline"}
              size="sm"
              onClick={() => handleSelect(entry)}
              aria-current={entry === safePage ? "page" : undefined}
              className={`h-9 min-w-9 px-3 rounded-xl text-sm font-bold cursor-pointer transition-all ${
                entry === safePage
                  ? "bg-[var(--primary-color)] hover:bg-orange-600 text-white border-0 shadow-md shadow-orange-500/25"
                  : "border-border bg-card hover:bg-muted text-foreground"
              }`}
            >
              {entry}
            </Button>
          )
        )}

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={safePage >= totalPages}
          onClick={() => handleSelect(safePage + 1)}
          className="h-9 px-3 rounded-xl border-border bg-card hover:bg-muted text-sm font-semibold disabled:opacity-40 cursor-pointer"
        >
          Next
          <ChevronRight className="size-4 ml-1" />
        </Button>
      </nav>
    </div>
  );
}
