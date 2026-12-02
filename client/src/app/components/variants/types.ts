export type DisplayType =
  | "image-swatch"
  | "color-swatch"
  | "button"
  | "price-card"
  | "dropdown"
  | "thumbnail"
  | "text-label"
  | "image-text-card";

export interface VariantValueConfig {
  id?: string;
  value: string;
  label?: string;
  image?: string;
  colorCode?: string;
  secondaryColorCode?: string;
  isActive?: boolean;
  displayOrder?: number;
}

export interface VariantAttributeConfig {
  id?: string;
  name: string;
  label?: string;
  slug?: string;
  displayType?: DisplayType;
  displayOrder?: number;
  required?: boolean;
  controlsGallery?: boolean;
  isFilterable?: boolean;
  isVariant?: boolean;
  values: (string | VariantValueConfig)[];
  rawValues?: string[];
}

export interface OptionStatus {
  exists: boolean;
  inStock: boolean;
  count: number;
  price?: number;
  compareAtPrice?: number | null;
  discountPercent?: number | null;
  sku?: string;
  image?: string;
}

export interface VariantSelectorProps {
  attribute: VariantAttributeConfig;
  selectedValue: string;
  onSelect: (attributeName: string, value: string) => void;
  getOptionStatus: (attributeName: string, value: string) => OptionStatus;
  productImages?: string[];
  allVariants?: any[];
}
