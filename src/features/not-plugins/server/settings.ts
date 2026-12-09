import "server-only";

import { defineSettingsDoc } from "@/features/settings/server/settings-doc";
import {
  STICKY_CART_DEFAULTS,
  normalizeStickyCartSettings,
} from "@/features/not-plugins/sticky-cart";
import {
  REVIEW_REQUEST_DEFAULTS,
  normalizeReviewRequestSettings,
} from "@/features/not-plugins/review-requests";
import {
  QUANTITY_BREAK_DEFAULTS,
  normalizeQuantityBreakSettings,
} from "@/features/not-plugins/quantity-breaks";
import {
  FREE_SHIPPING_BAR_DEFAULTS,
  normalizeFreeShippingBarSettings,
} from "@/features/not-plugins/free-shipping-bar";
import {
  PRODUCT_BADGE_DEFAULTS,
  normalizeProductBadgeSettings,
} from "@/features/not-plugins/product-badges";
import {
  BACK_IN_STOCK_DEFAULTS,
  normalizeBackInStockSettings,
} from "@/features/not-plugins/back-in-stock";

export const stickyCartSettingsDoc = defineSettingsDoc(
  "stickyCart",
  STICKY_CART_DEFAULTS,
  normalizeStickyCartSettings
);
export const getStickyCartSettings = stickyCartSettingsDoc.load;

export const reviewRequestSettingsDoc = defineSettingsDoc(
  "reviewRequests",
  REVIEW_REQUEST_DEFAULTS,
  normalizeReviewRequestSettings
);
export const getReviewRequestSettings = reviewRequestSettingsDoc.load;

export const quantityBreakSettingsDoc = defineSettingsDoc(
  "quantityBreaks",
  QUANTITY_BREAK_DEFAULTS,
  normalizeQuantityBreakSettings
);
export const getQuantityBreakSettings = quantityBreakSettingsDoc.load;

export const freeShippingBarSettingsDoc = defineSettingsDoc(
  "freeShippingBar",
  FREE_SHIPPING_BAR_DEFAULTS,
  normalizeFreeShippingBarSettings
);
export const getFreeShippingBarSettings = freeShippingBarSettingsDoc.load;

export const productBadgeSettingsDoc = defineSettingsDoc(
  "productBadges",
  PRODUCT_BADGE_DEFAULTS,
  normalizeProductBadgeSettings
);
export const getProductBadgeSettings = productBadgeSettingsDoc.load;

export const backInStockSettingsDoc = defineSettingsDoc(
  "backInStock",
  BACK_IN_STOCK_DEFAULTS,
  normalizeBackInStockSettings
);
export const getBackInStockSettings = backInStockSettingsDoc.load;
