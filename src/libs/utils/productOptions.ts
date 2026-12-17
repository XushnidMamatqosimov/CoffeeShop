import { Types } from "mongoose";
import { ProductCollection, ProductSize, ProductType } from "../enums/productEnum";
import { invalidInput, isRecord } from "./member";

export type Option = { _id: Types.ObjectId; variantSize: ProductSize; variantType?: ProductType; variantName: string; variantPrice: number; variantPriceOverride?: number; variantAvailable: boolean };
export function money(value: unknown): number {
  if ((typeof value !== "number" && (typeof value !== "string" || !value.trim()))) throw invalidInput();
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || !Number.isSafeInteger(Math.round(n * 100)) || Math.abs(n * 100 - Math.round(n * 100)) > 1e-7) throw invalidInput();
  return n;
}
function array(value: unknown, allowed: string[]): string[] {
  if (typeof value === "string") { try { value = JSON.parse(value); } catch { throw invalidInput(); } }
  if (!Array.isArray(value) || !value.length || value.some(v => typeof v !== "string" || !allowed.includes(v)) || new Set(value).size !== value.length) throw invalidInput();
  return value;
}
export function optionKey(size: unknown, type?: unknown): string { return `${size}|${type || ""}`; }
export function hasTypes(category: unknown): boolean { return category === ProductCollection.COFFEE || category === ProductCollection.TEA; }
export function optionLabel(size: ProductSize, type?: ProductType): string {
  const label = { SMALL:"Small", REGULAR:"Regular", LARGE:"Large", STANDARD:"Standard size" }[size];
  return type ? `${label} / ${type === ProductType.HOT ? "Hot" : "Ice"}` : label;
}
export function generateOptions(category: ProductCollection, sizesInput: unknown, typesInput: unknown, basePrice: number, previous: any[] = [], pricesInput?: unknown): Option[] {
  if (!Object.values(ProductCollection).includes(category)) throw invalidInput();
  const sizes = array(sizesInput, Object.values(ProductSize)) as ProductSize[];
  const types = hasTypes(category) ? array(typesInput, Object.values(ProductType)) as ProductType[] : [];
  if (!hasTypes(category) && typesInput !== undefined && !(Array.isArray(typesInput) && !typesInput.length) && typesInput !== "[]") throw invalidInput();
  let prices: Record<string, unknown> | undefined;
  if (pricesInput !== undefined) {
    if (typeof pricesInput === "string") { try { pricesInput = JSON.parse(pricesInput); } catch { throw invalidInput(); } }
    if (!isRecord(pricesInput)) throw invalidInput();
    prices = pricesInput;
  }
  const selected = sizes.flatMap(size => (types.length ? types : [undefined]).map(type => ({ size, type })));
  const keys = new Set(selected.map(v => optionKey(v.size, v.type)));
  if (prices && Object.keys(prices).some(key => !keys.has(key))) throw invalidInput();
  const seen = new Set<string>();
  const old = new Map<string, any>();
  for (const v of previous) {
    const key = optionKey(v.variantSize, v.variantType);
    if (seen.has(key)) throw invalidInput();
    seen.add(key); old.set(key, v);
  }
  const result: Option[] = selected.map(({size,type}) => {
    const key = optionKey(size,type), existing = old.get(key);
    const supplied = prices && Object.prototype.hasOwnProperty.call(prices,key) ? money(prices[key]) : undefined;
    const override = prices === undefined ? existing?.variantPriceOverride : supplied;
    return { _id: existing?._id || new Types.ObjectId(), variantSize:size, ...(type ? {variantType:type} : {}), variantName:optionLabel(size,type), variantPrice:override ?? basePrice, ...(override !== undefined && override !== null ? {variantPriceOverride:override} : {}), variantAvailable:true };
  });
  // Retire options rather than erase their identifiers. They can be restored later.
  for (const existing of previous) if (!keys.has(optionKey(existing.variantSize,existing.variantType))) result.push({ ...existing, variantAvailable:false });
  return result;
}
export function optionSummary<T extends {productVariants?: any[] | null; productCollection?: unknown}>(product: T): T & { availableSizes: ProductSize[]; availableTypes: ProductType[] } {
  const enabled = (product.productVariants || []).filter(v => v.variantAvailable);
  const availableSizes = Object.values(ProductSize).filter(size => enabled.some(v => v.variantSize === size));
  const availableTypes = hasTypes(product.productCollection) ? Object.values(ProductType).filter(type => enabled.some(v => v.variantType === type)) : [];
  return { ...product, availableSizes, availableTypes };
}
