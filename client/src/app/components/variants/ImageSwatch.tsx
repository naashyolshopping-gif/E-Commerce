import React from "react";
import { VariantSelectorProps, VariantValueConfig } from "./types";
import { ImageWithFallback } from "../figma/ImageWithFallback";

export const ImageSwatch: React.FC<VariantSelectorProps> = ({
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

      <div className="flex items-center gap-2.5 sm:gap-3 overflow-x-auto -mx-2 px-2 py-2 -my-1 scroll-px-2 no-scrollbar">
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
              className={`group relative flex-shrink-0 flex flex-col items-center rounded-lg sm:rounded-xl p-1 sm:p-1.5 transition-all cursor-pointer ${
                isSelected
                  ? "border-2 border-primary bg-primary/10 shadow-sm ring-2 ring-primary/20"
                  : isUnavailable
                  ? "opacity-35 cursor-not-allowed border border-border/40 grayscale"
                  : isOOS
                  ? "border border-border/80 hover:border-primary/50 opacity-70 bg-card"
                  : "border border-border hover:border-primary/60 hover:opacity-100 opacity-90 bg-card"
              }`}
            >
              <div className="w-12 sm:w-16 aspect-[4/5] rounded-md sm:rounded-lg overflow-hidden bg-muted/40 relative flex items-center justify-center">
                {imageSrc ? (
                  <ImageWithFallback
                    src={imageSrc}
                    alt={displayLabel}
                    className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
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
                    <span className="text-[8px] sm:text-[9px] font-bold text-white uppercase bg-red-600/90 px-1 py-0.5 rounded shadow">
                      OOS
                    </span>
                  </div>
                )}
              </div>
              <span
                className={`text-[10px] sm:text-xs font-semibold mt-1 max-w-[56px] sm:max-w-[68px] truncate text-center ${
                  isSelected ? "text-primary font-bold" : "text-muted-foreground"
                }`}
              >
                {displayLabel}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
