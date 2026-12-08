import type { CategoryRegistryItem, CustomDesignOption, DiscountTier, Product } from "@/types";

export const CUSTOM_DESIGN_OPTIONS: CustomDesignOption[] = [];

export const DEFAULT_DISCOUNT_TIERS: DiscountTier[] = [
  { min: 10, max: 22, pct: 10 },
  { min: 23, max: 40, pct: 20 },
  { min: 41, max: 70, pct: 30 },
  { min: 71, max: null, pct: 40 },
];

const subcategories = (entries: Array<[string, string]>) => entries.map(([slug, label]) => ({ slug, label }));

export const SEED_CATEGORIES: CategoryRegistryItem[] = [];



export const SEED_PRODUCTS: Product[] = [];