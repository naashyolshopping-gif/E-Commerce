import React from "react";
import { VariantSelectorProps, VariantValueConfig } from "./types";

export const PriceCardSelector: React.FC<VariantSelectorProps> = ({
  attribute,
  selectedValue,
  onSelect,
  getOptionStatus,
}) => {
  const label = attribute.label || attribute.name;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-xs sm:text-sm font-bold text-foreground uppercase tracking-wider flex items-baseline gap-2">
          <span>{label}:</span>
          <span className="text-primary font-black normal-case text-xs sm:text-base">
            {selectedValue || "Select"}
          </span>
        </h3>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
        {attribute.values.map((vItem, idx) => {
          const valObj: VariantValueConfig =
            typeof vItem === "object"
              ? vItem
              : { value: String(vItem), label: String(vItem) };
          const value = valObj.value;
          const displayLabel = value || valObj.label || "";
          const status = getOptionStatus(attribute.name, value);
          const isSelected = (selectedValue || "").toLowerCase() === value.toLowerCase();
          const isUnavailable = !status.exists;
          const isOOS = status.exists && !status.inStock;

          const price = status.price;
          const compareAtPrice = status.compareAtPrice;
          const discount =
            price && compareAtPrice && compareAtPrice > price
              ? Math.round(((compareAtPrice - price) / compareAtPrice) * 100)
              : null;

          return (
            <button
              key={valObj.id || `${value}-${idx}`}
              type="button"
              disabled={isUnavailable}
              onClick={() => onSelect(attribute.name, value)}
              title={`${displayLabel}${isUnavailable ? " (Unavailable)" : isOOS ? " (Out of Stock)" : ""}`}
              className={`relative flex flex-col text-left p-3 rounded-xl border transition-all cursor-pointer ${
                isSelected
                  ? "border-2 border-primary bg-primary/5 shadow-sm ring-1 ring-primary/30"
                  : isUnavailable
                  ? "opacity-35 border-dashed border-border/40 bg-muted/20 cursor-not-allowed"
                  : isOOS
                  ? "border border-border/60 bg-muted/30 opacity-70 hover:border-primary/50"
                  : "border border-border bg-card hover:border-primary/60 hover:bg-muted/30"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span
                  className={`text-xs sm:text-sm font-bold ${
                    isSelected ? "text-primary font-black" : "text-foreground"
                  }`}
                >
                  {displayLabel}
                </span>

                {isOOS ? (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-red-500 bg-red-500/10 px-1.5 py-0.5 rounded">
                    Out of Stock
                  </span>
                ) : isUnavailable ? (
                  <span className="text-[10px] font-medium text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                    Unavailable
                  </span>
                ) : status.count > 0 && status.count < 10 ? (
                  <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/15 px-1.5 py-0.5 rounded">
                    Limited Stock
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-emerald-600 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                    In Stock
                  </span>
                )}
              </div>

              {price !== undefined && price !== null && (
                <div className="flex items-baseline gap-1.5 flex-wrap mt-auto">
                  {discount && (
                    <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                      ↓{discount}%
                    </span>
                  )}
                  {compareAtPrice && compareAtPrice > price && (
                    <span className="text-xs text-muted-foreground line-through">
                      AED {compareAtPrice.toLocaleString()}
                    </span>
                  )}
                  <span className="text-sm sm:text-base font-extrabold text-foreground">
                    AED {price.toLocaleString()}
                  </span>
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
