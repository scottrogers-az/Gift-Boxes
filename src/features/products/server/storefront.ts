import "server-only";

import { unstable_cache } from "next/cache";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { productFromDoc, productsCol } from "./repo";
import { sampleCollections, sampleProducts } from "@/features/products/sample-catalog";
import { isProductAvailable, priceRange } from "@/features/products/variants";
import type { Product } from "@/features/products/types";
import type { Collection, CollectionSortOrder } from "@/features/collections/types";
import {
  collectionFromDoc,
  collectionsCol,
} from "@/features/collections/server/repo";

export const PRODUCTS_TAG = "products";
export const COLLECTIONS_TAG = "collections";

interface Catalog {
  products: Product[];
  collections: Collection[];
}

// Storefront reads go through the Admin SDK on the server, so Firestore rules never
// expose draft products or unpublished collections. Without Firebase Admin the
// sample catalogue keeps the storefront rendering.
// Supplier cost and source ids are admin-only; storefront products reach the browser.
function withoutSupplierData(product: Product): Product {
  return {
    ...product,
    variants: product.variants.map((v) => {
      const copy = { ...v };
      delete copy.supplier;
      return copy;
    }),
  };
}

const cachedCatalog = unstable_cache(
  async (source: "firestore" | "sample"): Promise<Catalog> => {
    if (source === "sample") {
      return { products: sampleProducts(), collections: sampleCollections() };
    }
    const [productSnap, collectionSnap] = await Promise.all([
      productsCol().where("status", "==", "active").get(),
      collectionsCol().get(),
    ]);
    return {
      products: productSnap.docs
        .map(productFromDoc)
        .filter((p): p is Product => p !== null && p.status === "active")
        .map(withoutSupplierData),
      collections: collectionSnap.docs
        .map(collectionFromDoc)
        .filter((c): c is Collection => c !== null && c.publishedAt !== null),
    };
  },
  ["storefront-catalog-v1"],
  { tags: [PRODUCTS_TAG, COLLECTIONS_TAG], revalidate: 3600 },
);

// Errors throw out of the cached function so a failed read is never cached.
async function readCatalog(): Promise<Catalog> {
  try {
    return await cachedCatalog(isAdminConfigured() ? "firestore" : "sample");
  } catch (err) {
    console.error("Storefront catalogue read failed", err);
    return { products: [], collections: [] };
  }
}

export type ProductSort =
  | "featured"
  | "best-selling"
  | "title-asc"
  | "title-desc"
  | "price-asc"
  | "price-desc"
  | "created-desc"
  | "created-asc";

export interface ProductFilters {
  available?: boolean;
  productTypes?: string[];
  vendors?: string[];
  tags?: string[];
  /** Minor units. */
  minPrice?: number;
  maxPrice?: number;
  query?: string;
}

export interface ListProductsOptions {
  /** Collection handle. */
  collection?: string;
  sort?: ProductSort;
  filters?: ProductFilters;
  page?: number;
  pageSize?: number;
}

export interface ProductPage {
  products: Product[];
  total: number;
  page: number;
  pageCount: number;
}

const COLLECTION_SORT: Record<CollectionSortOrder, ProductSort> = {
  manual: "featured",
  "best-selling": "best-selling",
  "alpha-asc": "title-asc",
  "alpha-desc": "title-desc",
  "price-asc": "price-asc",
  "price-desc": "price-desc",
  "created-desc": "created-desc",
  created: "created-asc",
};

function applyFilters(products: Product[], filters: ProductFilters): Product[] {
  const lower = (list?: string[]) => list?.map((v) => v.toLowerCase()) ?? [];
  const types = lower(filters.productTypes);
  const vendors = lower(filters.vendors);
  const tags = lower(filters.tags);
  const query = filters.query?.trim().toLowerCase();
  return products.filter((p) => {
    const { min } = priceRange(p);
    if (filters.available && !isProductAvailable(p)) return false;
    if (types.length && !types.includes((p.productType ?? "").toLowerCase())) return false;
    if (vendors.length && !vendors.includes((p.vendor ?? "").toLowerCase())) return false;
    if (tags.length && !p.tags.some((t) => tags.includes(t.toLowerCase()))) return false;
    if (filters.minPrice !== undefined && min < filters.minPrice) return false;
    if (filters.maxPrice !== undefined && min > filters.maxPrice) return false;
    if (query && !`${p.title} ${p.productType ?? ""} ${p.vendor ?? ""} ${p.tags.join(" ")}`.toLowerCase().includes(query)) {
      return false;
    }
    return true;
  });
}

function sortProducts(products: Product[], sort: ProductSort, order?: string[]): Product[] {
  const list = [...products];
  const position = (id: string) => {
    const index = order?.indexOf(id) ?? -1;
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  };
  switch (sort) {
    case "title-asc":
      return list.sort((a, b) => a.title.localeCompare(b.title));
    case "title-desc":
      return list.sort((a, b) => b.title.localeCompare(a.title));
    case "price-asc":
      return list.sort((a, b) => priceRange(a).min - priceRange(b).min);
    case "price-desc":
      return list.sort((a, b) => priceRange(b).min - priceRange(a).min);
    case "created-desc":
      return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    case "created-asc":
      return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    default:
      return order
        ? list.sort((a, b) => position(a.id) - position(b.id))
        : list.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.title.localeCompare(b.title));
  }
}

export async function listProducts(options: ListProductsOptions = {}): Promise<ProductPage> {
  const { products, collections } = await readCatalog();
  let list = products;
  let order: string[] | undefined;
  let sort = options.sort;

  if (options.collection) {
    const collection = collections.find((c) => c.handle === options.collection);
    if (!collection) return { products: [], total: 0, page: 1, pageCount: 0 };
    list = list.filter((p) => p.collectionIds.includes(collection.id));
    order = collection.productOrder;
    sort ??= COLLECTION_SORT[collection.sortOrder];
  }

  list = sortProducts(applyFilters(list, options.filters ?? {}), sort ?? "featured", order);
  const pageSize = Math.max(1, options.pageSize ?? (list.length || 1));
  const pageCount = Math.ceil(list.length / pageSize);
  const page = Math.min(Math.max(1, options.page ?? 1), Math.max(1, pageCount));
  return {
    products: list.slice((page - 1) * pageSize, page * pageSize),
    total: list.length,
    page,
    pageCount,
  };
}

export async function getProductByHandle(handle: string): Promise<Product | null> {
  const { products } = await readCatalog();
  return products.find((p) => p.handle === handle) ?? null;
}

/** Supports old id-based product URLs. */
export async function getStorefrontProductById(id: string): Promise<Product | null> {
  const { products } = await readCatalog();
  return products.find((p) => p.id === id) ?? null;
}

export async function getStorefrontProductsByIds(ids: string[]): Promise<Product[]> {
  const { products } = await readCatalog();
  const byId = new Map(products.map((p) => [p.id, p]));
  return ids.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));
}

export async function getRelatedProducts(product: Product, limit = 4): Promise<Product[]> {
  const { products } = await readCatalog();
  const others = products.filter((p) => p.id !== product.id);
  const shared = others.filter((p) => p.collectionIds.some((id) => product.collectionIds.includes(id)));
  return [...shared, ...others.filter((p) => !shared.includes(p))].slice(0, limit);
}

export async function getCollectionByHandle(handle: string): Promise<Collection | null> {
  const { collections } = await readCatalog();
  return collections.find((c) => c.handle === handle) ?? null;
}

export async function listCollections(): Promise<Collection[]> {
  const { collections } = await readCatalog();
  return [...collections].sort((a, b) => a.title.localeCompare(b.title));
}
