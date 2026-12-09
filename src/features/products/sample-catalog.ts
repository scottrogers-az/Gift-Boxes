import catalog from "@/config/sample-store/catalog.json";
import { variantTitle } from "./variants";
import type { Product, ProductMedia, ProductVariant } from "./types";
import type { Collection } from "@/features/collections/types";

// Sample records use the handle as their id so reviews, wishlists and carts keep
// pointing at the same product after the sample store is seeded into Firestore.
const SAMPLE_DATE = "2026-11-01T00:00:00.000Z";
const SAMPLE_STOCK = 25;

interface CatalogImage {
  file: string;
  alt: string;
  color?: string;
  width: number;
  height: number;
}

interface CatalogProduct {
  handle: string;
  title: string;
  descriptionHtml: string;
  vendor: string;
  productType: string;
  tags: string[];
  collections: string[];
  options: { name: string; values: string[] }[];
  priceCents: Record<string, number>;
  compareAtPriceCents?: Record<string, number>;
  /** Stock by "Size/Color" or by colour; anything unlisted gets SAMPLE_STOCK. */
  stock?: Record<string, number>;
  images: CatalogImage[];
}

function mediaId(file: string): string {
  return file.split("/").pop()!.replace(/\.[a-z0-9]+$/i, "");
}

function skuPart(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]+/g, "");
}

function buildProduct(entry: CatalogProduct): Product {
  const media: ProductMedia[] = entry.images.map((img) => ({
    id: mediaId(img.file),
    src: img.file,
    alt: img.alt,
    width: img.width,
    height: img.height,
  }));
  const [sizeOption, colorOption] = entry.options;
  const variants: ProductVariant[] = [];
  for (const size of sizeOption.values) {
    for (const color of colorOption.values) {
      const image = entry.images.find((img) => img.color === color);
      variants.push({
        id: `${entry.handle}-${skuPart(size)}-${skuPart(color)}`.toLowerCase(),
        title: variantTitle([size, color]),
        optionValues: [size, color],
        price: entry.priceCents[size] ?? 0,
        compareAtPrice: entry.compareAtPriceCents?.[size] ?? null,
        sku: `${skuPart(entry.handle)}-${skuPart(size)}-${skuPart(color)}`,
        barcode: null,
        inventoryQuantity: entry.stock?.[`${size}/${color}`] ?? entry.stock?.[color] ?? SAMPLE_STOCK,
        inventoryPolicy: "deny",
        tracked: true,
        weight: 0.4,
        weightUnit: "kg",
        requiresShipping: true,
        imageId: image ? mediaId(image.file) : null,
      });
    }
  }
  return {
    id: entry.handle,
    handle: entry.handle,
    title: entry.title,
    descriptionHtml: entry.descriptionHtml,
    status: "active",
    vendor: entry.vendor,
    productType: entry.productType,
    tags: entry.tags,
    options: entry.options,
    variants,
    media,
    collectionIds: entry.collections,
    seo: { title: null, description: null },
    createdAt: SAMPLE_DATE,
    updatedAt: SAMPLE_DATE,
  };
}

export function sampleProducts(): Product[] {
  return (catalog.products as unknown as CatalogProduct[]).map(buildProduct);
}

export function sampleCollections(): Collection[] {
  const products = sampleProducts();
  return catalog.collections.map((c) => ({
    id: c.handle,
    handle: c.handle,
    title: c.title,
    descriptionHtml: `<p>${c.description}</p>`,
    image: {
      src: c.image.file,
      alt: c.image.alt,
      width: c.image.width,
      height: c.image.height,
    },
    sortOrder: "manual",
    productOrder: products
      .filter((p) => p.collectionIds.includes(c.handle))
      .map((p) => p.id),
    seo: { title: null, description: null },
    publishedAt: SAMPLE_DATE,
    createdAt: SAMPLE_DATE,
    updatedAt: SAMPLE_DATE,
  }));
}
