import React from "react";
import { VariantSelectorProps, VariantValueConfig } from "./types";
import { ImageWithFallback } from "../figma/ImageWithFallback";

export const ImageTextCardSelector: React.FC<VariantSelectorProps> = ({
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

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
          const imageSrc = valObj.image || status.image || "";

          return (
            <button
              key={valObj.id || `${value}-${idx}`}
              type="button"
              disabled={isUnavailable}
              onClick={() => onSelect(attribute.name, value)}
              title={`${displayLabel}${isUnavailable ? " (Unavailable)" : isOOS ? " (Out of Stock)" : ""}`}
              className={`flex items-center gap-3 p-2.5 rounded-xl border transition-all cursor-pointer text-left ${
                isSelected
                  ? "border-2 border-primary bg-primary/5 shadow-xs ring-1 ring-primary/20"
                  : isUnavailable
                  ? "opacity-35 border-dashed border-border/40 bg-muted/20 cursor-not-allowed"
                  : isOOS
                  ? "border border-border/60 bg-muted/30 opacity-70 hover:border-primary/50"
                  : "border border-border bg-card hover:border-primary/60 hover:bg-muted/30"
              }`}
            >
              <div className="w-12 h-12 rounded-lg overflow-hidden bg-muted/50 flex-shrink-0 relative border border-border/60">
                {imageSrc ? (
                  <ImageWithFallback
                    src={imageSrc}
                    alt={displayLabel}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center font-bold text-[10px] text-white"
                    style={{ backgroundColor: valObj.colorCode || "#f97316" }}
                  >
                    {displayLabel.slice(0, 3)}
                  </div>
                )}
                {isOOS && (
                  <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                    <span className="text-[8px] font-bold text-white uppercase bg-red-600 px-1 py-0.2 rounded">
                      OOS
                    </span>
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <p
                  className={`text-xs sm:text-sm font-bold truncate ${
                    isSelected ? "text-primary font-black" : "text-foreground"
                  }`}
                >
                  {displayLabel}
                </p>
                {status.price !== undefined && status.price !== null && (
                  <p className="text-xs font-semibold text-muted-foreground mt-0.5">
                    AED {status.price.toLocaleString()}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
