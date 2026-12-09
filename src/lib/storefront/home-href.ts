import { isSellerDeployment } from "@/config/landing";
import { SELLER_STORE_HOME } from "@/config/seller-paths";

export function storeHomeHref(): string {
  return isSellerDeployment() ? SELLER_STORE_HOME : "/";
}
