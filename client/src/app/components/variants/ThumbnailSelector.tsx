import React from "react";
import { VariantSelectorProps, VariantValueConfig } from "./types";
import { ImageWithFallback } from "../figma/ImageWithFallback";

export const ThumbnailSelector: React.FC<VariantSelectorProps> = ({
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
              className={`relative rounded-lg p-0.5 transition-all cursor-pointer flex-shrink-0 ${
                isSelected
                  ? "ring-2 ring-primary ring-offset-2 ring-offset-background shadow-xs"
                  : isUnavailable
                  ? "opacity-30 cursor-not-allowed grayscale"
                  : "hover:ring-1 hover:ring-primary/60 opacity-90 hover:opacity-100"
              }`}
            >
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-md overflow-hidden bg-muted/40 relative flex items-center justify-center border border-border">
                {imageSrc ? (
                  <ImageWithFallback
                    src={imageSrc}
                    alt={displayLabel}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[10px] font-bold text-muted-foreground">
                    {displayLabel.slice(0, 4)}
                  </span>
                )}
                {isOOS && (
                  <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                    <span className="text-[8px] font-bold text-white uppercase bg-red-600/90 px-1 py-0.2 rounded">
                      OOS
                    </span>
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
