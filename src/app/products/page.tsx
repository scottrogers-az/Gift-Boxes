import { redirect } from "next/navigation";

// Shopify's catalogue lives at /collections/all.
export default function ProductsPage() {
  redirect("/collections/all");
}
