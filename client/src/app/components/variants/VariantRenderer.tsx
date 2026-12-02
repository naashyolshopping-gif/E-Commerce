import React from "react";
import { VariantSelectorProps, DisplayType } from "./types";
import { ImageSwatch } from "./ImageSwatch";
import { ColorSwatch } from "./ColorSwatch";
import { ButtonSelector } from "./ButtonSelector";
import { PriceCardSelector } from "./PriceCardSelector";
import { DropdownSelector } from "./DropdownSelector";
import { ThumbnailSelector } from "./ThumbnailSelector";
import { TextLabelSelector } from "./TextLabelSelector";
import { ImageTextCardSelector } from "./ImageTextCardSelector";

const COMPONENT_REGISTRY: Record<
  DisplayType,
  React.FC<VariantSelectorProps>
> = {
  "image-swatch": ImageSwatch,
  "color-swatch": ColorSwatch,
  "button": ButtonSelector,
  "price-card": PriceCardSelector,
  "dropdown": DropdownSelector,
  "thumbnail": ThumbnailSelector,
  "text-label": TextLabelSelector,
  "image-text-card": ImageTextCardSelector,
};

export const VariantRenderer: React.FC<VariantSelectorProps> = (props) => {
  const { attribute } = props;

  // Resolve displayType
  let resolvedType: DisplayType = attribute.displayType as DisplayType;

  if (!resolvedType || !COMPONENT_REGISTRY[resolvedType]) {
    // Intelligent fallback based on attribute metadata and values
    const lowerName = (attribute.name || "").toLowerCase();
    const hasImages = (attribute.values || []).some(
      (v) => typeof v === "object" && Boolean(v?.image)
    );
    const hasColorCodes = (attribute.values || []).some(
      (v) => typeof v === "object" && Boolean(v?.colorCode)
    );

    if (hasImages) {
      resolvedType = "image-swatch";
    } else if (hasColorCodes || ["color", "colour", "shade"].includes(lowerName)) {
      resolvedType = "color-swatch";
    } else if ((attribute.values || []).length > 8) {
      resolvedType = "dropdown";
    } else {
      resolvedType = "button";
    }
  }

  const Component = COMPONENT_REGISTRY[resolvedType] || ButtonSelector;

  return <Component {...props} />;
};

export default VariantRenderer;
