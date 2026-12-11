import React from "react";
import { VariantSelectorProps, VariantValueConfig } from "./types";
import { ChevronDown } from "lucide-react";

export const DropdownSelector: React.FC<VariantSelectorProps> = ({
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

      <div className="relative max-w-sm">
        <select
          value={selectedValue || ""}
          onChange={(e) => onSelect(attribute.name, e.target.value)}
          className="w-full appearance-none bg-card border border-border text-foreground font-semibold text-xs sm:text-sm rounded-lg sm:rounded-xl px-3.5 py-2.5 pr-10 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all cursor-pointer shadow-xs"
        >
          <option value="" disabled>
            -- Choose {label} --
          </option>
          {attribute.values.map((vItem, idx) => {
            const valObj: VariantValueConfig =
              typeof vItem === "object"
                ? vItem
                : { value: String(vItem), label: String(vItem) };
            const value = valObj.value;
            const displayLabel = value || valObj.label || "";
            const status = getOptionStatus(attribute.name, value);
            const isUnavailable = !status.exists;
            const isOOS = status.exists && !status.inStock;

            let suffix = "";
            if (isUnavailable) suffix = " (Unavailable)";
            else if (isOOS) suffix = " (Out of Stock)";
            else if (status.price) suffix = ` - AED ${status.price.toLocaleString()}`;

            return (
              <option
                key={valObj.id || `${value}-${idx}`}
                value={value}
                disabled={isUnavailable}
              >
                {displayLabel}
                {suffix}
              </option>
            );
          })}
        </select>
        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground">
          <ChevronDown className="size-4" />
        </div>
      </div>
    </div>
  );
};
