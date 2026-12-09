import type { ReactNode } from "react";
import type { Product } from "@/features/products/types";
import type { Collection } from "@/features/collections/types";
import type { SectionSchema, Theme, ThemeSection, ThemeTemplateName } from "./types";

export type SearchParams = Record<string, string | string[] | undefined>;

/** What a template is rendering, passed to every section. */
export interface StorefrontContext {
  template: ThemeTemplateName;
  theme: Theme;
  preview: boolean;
  storeName: string;
  searchParams: SearchParams;
  product?: Product;
  /** `null` is the built-in "all" collection. */
  collection?: Collection | null;
  page?: { title: string; html: string };
}

export interface SectionProps {
  section: ThemeSection;
  context: StorefrontContext;
}

export interface SectionModule {
  schema: SectionSchema;
  Component: (props: SectionProps) => ReactNode | Promise<ReactNode>;
}

export function searchParam(params: SearchParams, key: string): string {
  const v = params[key];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export function searchParamList(params: SearchParams, key: string): string[] {
  const v = params[key];
  return (Array.isArray(v) ? v : v ? [v] : []).filter(Boolean);
}
