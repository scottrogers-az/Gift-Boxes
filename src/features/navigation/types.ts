import type { IsoDateTime } from "@/features/shared/types";

export type MenuItemType =
  | "frontpage"
  | "catalog"
  | "collection"
  | "product"
  | "page"
  | "policy"
  | "search"
  | "http";

export interface MenuItem {
  id: string;
  title: string;
  type: MenuItemType;
  /** Handle of the linked collection/product/page/policy. */
  resourceId: string | null;
  url: string;
  items: MenuItem[];
}

export interface Menu {
  /** e.g. "main-menu", "footer". */
  handle: string;
  title: string;
  items: MenuItem[];
  updatedAt: IsoDateTime | null;
}

export const MAX_MENU_DEPTH = 2;
