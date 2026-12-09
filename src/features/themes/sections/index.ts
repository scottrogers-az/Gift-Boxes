import "server-only";

import type { SectionModule } from "@/features/themes/section-contract";
import type { SectionSchema } from "@/features/themes/types";
import * as announcementBar from "./announcement-bar";
import * as header from "./header";
import * as footer from "./footer";
import * as slideshow from "./slideshow";
import * as imageBanner from "./image-banner";
import * as featuredCollection from "./featured-collection";
import * as collectionList from "./collection-list";
import * as imageWithText from "./image-with-text";
import * as richText from "./rich-text";
import * as multicolumn from "./multicolumn";
import * as testimonials from "./testimonials";
import * as faq from "./faq";
import * as newsletter from "./newsletter";
import * as video from "./video";
import * as recentlyViewed from "./recently-viewed";
import * as mainProduct from "./main-product";
import * as relatedProducts from "./related-products";
import * as productReviews from "./product-reviews";
import * as mainCollection from "./main-collection";
import * as mainCollections from "./main-collections";
import * as mainPage from "./main-page";
import * as mainCart from "./main-cart";
import * as mainSearch from "./main-search";
import * as main404 from "./main-404";
import * as mainPassword from "./main-password";

const MODULES: SectionModule[] = [
  announcementBar,
  header,
  footer,
  slideshow,
  imageBanner,
  featuredCollection,
  collectionList,
  imageWithText,
  richText,
  multicolumn,
  testimonials,
  faq,
  newsletter,
  video,
  recentlyViewed,
  mainProduct,
  relatedProducts,
  productReviews,
  mainCollection,
  mainCollections,
  mainPage,
  mainCart,
  mainSearch,
  main404,
  mainPassword,
];

/** Section type → `{ schema, Component }`. A new section is one file plus one line here. */
export const SECTION_REGISTRY: Record<string, SectionModule> = Object.fromEntries(
  MODULES.map((m) => [m.schema.type, m]),
);

export function sectionSchemas(): SectionSchema[] {
  return MODULES.map((m) => m.schema);
}

export function getSectionSchema(type: string): SectionSchema | undefined {
  return SECTION_REGISTRY[type]?.schema;
}
