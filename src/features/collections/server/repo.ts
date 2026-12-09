import "server-only";

import type { DocumentSnapshot } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { slugify, uniqueHandle } from "@/features/products/handle";
import { cleanString, isSafeMediaSrc } from "@/features/products/normalize";
import { sanitizeHtml } from "@/features/products/sanitize-html";
import {
  COLLECTION_SORT_OPTIONS,
  type Collection,
  type CollectionInput,
  type CollectionSortOrder,
} from "@/features/collections/types";

export const COLLECTIONS = "collections";

export function collectionsCol() {
  return getAdminDb().collection(COLLECTIONS);
}

type Raw = Record<string, unknown>;
const asRecord = (v: unknown): Raw => (v && typeof v === "object" ? (v as Raw) : {});
const SORT_VALUES = new Set(COLLECTION_SORT_OPTIONS.map((o) => o.value));

export function normalizeCollectionInput(
  input: unknown,
): { ok: true; value: CollectionInput } | { ok: false; error: string } {
  const raw = asRecord(input);
  const title = cleanString(raw.title);
  if (!title) return { ok: false, error: "Title can't be blank." };
  const image = asRecord(raw.image);
  const imageSrc = cleanString(image.src, 2048);
  const seo = asRecord(raw.seo);
  const sortOrder = SORT_VALUES.has(raw.sortOrder as CollectionSortOrder)
    ? (raw.sortOrder as CollectionSortOrder)
    : "manual";
  const publishedAt =
    typeof raw.publishedAt === "string" && raw.publishedAt ? raw.publishedAt : null;
  return {
    ok: true,
    value: {
      handle: slugify(cleanString(raw.handle) || title),
      title,
      descriptionHtml: sanitizeHtml(cleanString(raw.descriptionHtml, 100_000)),
      image:
        imageSrc && isSafeMediaSrc(imageSrc)
          ? { src: imageSrc, alt: cleanString(image.alt, 512) }
          : null,
      sortOrder,
      productOrder: Array.from(
        new Set(
          (Array.isArray(raw.productOrder) ? raw.productOrder : [])
            .map((x) => cleanString(x, 128))
            .filter(Boolean),
        ),
      ),
      seo: {
        title: cleanString(seo.title, 70) || null,
        description: cleanString(seo.description, 320) || null,
      },
      publishedAt,
    },
  };
}

function isoOr(value: unknown, fallback: string): string {
  if (typeof value === "string") return value;
  const date = (value as { toDate?: () => Date } | null)?.toDate?.();
  return date ? date.toISOString() : fallback;
}

export function collectionFromDoc(snap: DocumentSnapshot): Collection | null {
  const data = snap.data();
  if (!data) return null;
  const normalized = normalizeCollectionInput(data);
  if (!normalized.ok) return null;
  const now = new Date().toISOString();
  return {
    id: snap.id,
    ...normalized.value,
    handle: typeof data.handle === "string" && data.handle ? data.handle : normalized.value.handle,
    createdAt: isoOr(data.createdAt, now),
    updatedAt: isoOr(data.updatedAt, now),
  };
}

export async function getCollection(id: string): Promise<Collection | null> {
  if (!id || id.includes("/")) return null;
  return collectionFromDoc(await collectionsCol().doc(id).get());
}

export async function listAllCollections(): Promise<Collection[]> {
  const snap = await collectionsCol().get();
  return snap.docs
    .map(collectionFromDoc)
    .filter((c): c is Collection => c !== null)
    .sort((a, b) => a.title.localeCompare(b.title));
}

export async function findCollectionIdByHandle(handle: string): Promise<string | null> {
  const snap = await collectionsCol().where("handle", "==", handle).limit(1).get();
  return snap.empty ? null : snap.docs[0].id;
}

async function isHandleTaken(handle: string, exceptId?: string): Promise<boolean> {
  // `/collections/all` is the built-in every-product collection.
  if (handle === "all") return true;
  const snap = await collectionsCol().where("handle", "==", handle).limit(2).get();
  return snap.docs.some((d) => d.id !== exceptId);
}

export function newCollectionId(): string {
  return collectionsCol().doc().id;
}

export async function saveCollection(id: string, input: CollectionInput): Promise<Collection> {
  const ref = collectionsCol().doc(id);
  const previous = collectionFromDoc(await ref.get());
  const handle = await uniqueHandle(input.handle || input.title, (h) => isHandleTaken(h, id));
  const now = new Date().toISOString();
  const data = { ...input, handle, createdAt: previous?.createdAt ?? now, updatedAt: now };
  await ref.set(data);
  return { id, ...data };
}

export async function deleteCollection(id: string): Promise<void> {
  await collectionsCol().doc(id).delete();
}
