import React from "react";
import { VariantSelectorProps, VariantValueConfig } from "./types";

export const TextLabelSelector: React.FC<VariantSelectorProps> = ({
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

      <div className="flex flex-wrap gap-2">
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
              className={`px-3 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${
                isSelected
                  ? "bg-primary text-primary-foreground border-primary shadow-xs"
                  : isUnavailable
                  ? "opacity-35 border-dashed border-border/50 text-muted-foreground bg-muted/20 cursor-not-allowed"
                  : isOOS
                  ? "border-border/60 text-muted-foreground bg-muted/40 hover:border-primary/50"
                  : "bg-card text-foreground border-border hover:border-primary/60 hover:bg-muted/40"
              }`}
            >
              <span>{displayLabel}</span>
              {isOOS && <span className="ml-1 text-[10px] opacity-75">(OOS)</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
};
