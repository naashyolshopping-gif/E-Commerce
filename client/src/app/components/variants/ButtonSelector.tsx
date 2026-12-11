import React from "react";
import { VariantSelectorProps, VariantValueConfig } from "./types";

export const ButtonSelector: React.FC<VariantSelectorProps> = ({
  attribute,
  selectedValue,
  onSelect,
  getOptionStatus,
}) => {
  const label = attribute.label || attribute.name;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-baseline gap-2">
          <h3 className="text-xs sm:text-sm font-bold text-foreground uppercase tracking-wider">
            {label}:
          </h3>
          <span className="text-primary font-black text-xs sm:text-sm">
            {selectedValue || "Select"}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 sm:gap-2.5">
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

          return (
            <button
              key={valObj.id || `${value}-${idx}`}
              type="button"
              disabled={isUnavailable}
              onClick={() => onSelect(attribute.name, value)}
              title={`${displayLabel}${isUnavailable ? " (Unavailable)" : isOOS ? " (Out of Stock)" : ""}`}
              className={`relative min-w-[44px] sm:min-w-[54px] h-8 sm:h-10 px-3 sm:px-4 flex items-center justify-center text-xs sm:text-sm font-bold rounded-md sm:rounded-lg border transition-all cursor-pointer select-none ${
                isSelected && !isOOS && !isUnavailable
                  ? "border-2 border-primary bg-primary/10 text-primary shadow-xs font-black ring-1 ring-primary/30"
                  : isSelected && (isOOS || isUnavailable)
                  ? "border-2 border-primary bg-red-500/10 text-red-500 font-black"
                  : isUnavailable
                  ? "border-dashed border-border/50 text-muted-foreground/30 bg-muted/20 cursor-not-allowed"
                  : isOOS
                  ? "border-dashed border-muted-foreground/40 text-muted-foreground/50 bg-muted/30 hover:border-muted-foreground/70"
                  : "border-border/80 text-foreground hover:border-primary/70 bg-card hover:bg-muted/40"
              }`}
            >
              {/* Flipkart-style Diagonal Strikethrough for Out of Stock or Unavailable */}
              {(isOOS || isUnavailable) && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden rounded-md sm:rounded-lg">
                  <div className="w-[145%] h-[1.5px] bg-muted-foreground/40 rotate-[-28deg]" />
                </div>
              )}
              <span>{displayLabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
