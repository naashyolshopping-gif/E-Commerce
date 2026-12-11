import React from "react";
import { Check } from "lucide-react";
import { VariantSelectorProps, VariantValueConfig } from "./types";

export const ColorSwatch: React.FC<VariantSelectorProps> = ({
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

      <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 py-1.5 px-1.5 -mx-1.5">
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
          const colorCode = valObj.colorCode || "#9ca3af";
          const secCode = valObj.secondaryColorCode;

          const backgroundStyle = secCode
            ? `linear-gradient(135deg, ${colorCode} 50%, ${secCode} 50%)`
            : colorCode;

          return (
            <button
              key={valObj.id || `${value}-${idx}`}
              type="button"
              disabled={isUnavailable}
              onClick={() => onSelect(attribute.name, value)}
              title={`${displayLabel}${isUnavailable ? " (Unavailable)" : isOOS ? " (Out of Stock)" : ""}`}
              className={`group relative flex items-center justify-center rounded-full p-0.5 transition-all cursor-pointer ${
                isSelected
                  ? "ring-2 ring-primary ring-offset-2 ring-offset-background scale-110 shadow-sm"
                  : isUnavailable
                  ? "opacity-30 cursor-not-allowed grayscale"
                  : "hover:scale-105 opacity-90 hover:opacity-100"
              }`}
            >
              <div
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-black/15 shadow-inner flex items-center justify-center relative overflow-hidden"
                style={{ background: backgroundStyle }}
              >
                {isSelected && (
                  <Check
                    className="size-4 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] text-white"
                    strokeWidth={3}
                  />
                )}
                {isOOS && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="w-[140%] h-[2px] bg-red-600 rotate-45 shadow" />
                  </div>
                )}
              </div>
              <span className="sr-only">{displayLabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
