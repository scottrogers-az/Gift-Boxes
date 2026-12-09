import { newBlock } from "@/features/email/blocks";
import type { EmailDesign } from "@/features/email/types";

export interface StarterTemplate {
  id: string;
  name: string;
  description: string;
  subject: string;
  build: () => EmailDesign;
}

const design = (blocks: EmailDesign["blocks"]): EmailDesign => ({ settings: {}, blocks: [...blocks, newBlock("footer")] });

// Placeholder copy is flagged so the review step can ask for it to be replaced, like Shopify.
export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: "sale",
    name: "Sale",
    description: "Announce a promotion with a discount code and best sellers.",
    subject: "Our sale starts now",
    build: () =>
      design([
        newBlock("header"),
        newBlock("image", { alt: "Sale" }),
        newBlock("heading", { text: "Up to 30% off, this week only" }, ["text"]),
        newBlock("text", { text: "Hi {{first_name | there}}, our biggest sale of the season is here. Stock up on favourites before they're gone.", align: "center" }, ["text"]),
        newBlock("discount", { code: "", title: "Use this code at checkout" }),
        newBlock("products", { source: "best_sellers", count: 4 }),
        newBlock("button", { label: "Shop the sale", link: "/collections/all" }),
        newBlock("social"),
      ]),
  },
  {
    id: "new-arrivals",
    name: "New arrivals",
    description: "Show off what just landed in a collection.",
    subject: "Just landed: new arrivals",
    build: () =>
      design([
        newBlock("header"),
        newBlock("heading", { text: "New this week" }, ["text"]),
        newBlock("text", { text: "We've just added fresh pieces to the store. Here's a first look.", align: "center" }, ["text"]),
        newBlock("products", { source: "collection", count: 4 }),
        newBlock("button", { label: "See everything new", link: "/collections/all" }),
        newBlock("social"),
      ]),
  },
  {
    id: "newsletter",
    name: "Newsletter",
    description: "A story with an image, text and a call to action.",
    subject: "News from the store",
    build: () =>
      design([
        newBlock("header"),
        newBlock("image", { alt: "" }),
        newBlock("heading", { text: "What we've been up to" }, ["text"]),
        newBlock(
          "text",
          { text: "Hi {{first_name | there}},\n\nShare a story, a tip or behind-the-scenes news with your customers here." },
          ["text"],
        ),
        newBlock("button", { label: "Read more", link: "/" }),
        newBlock("divider"),
        newBlock("products", { source: "best_sellers", count: 2 }),
        newBlock("social"),
      ]),
  },
  {
    id: "product-spotlight",
    name: "Product spotlight",
    description: "Feature one product front and centre.",
    subject: "Meet our favourite",
    build: () =>
      design([
        newBlock("header"),
        newBlock("heading", { text: "Meet our favourite" }, ["text"]),
        newBlock("products", { source: "manual", count: 1, columns: "1" }),
        newBlock("text", { text: "Tell customers why they'll love it: what it's made of, how it's used, what makes it special.", align: "center" }, ["text"]),
        newBlock("social"),
      ]),
  },
  {
    id: "blank",
    name: "Start from scratch",
    description: "Just your logo and footer.",
    subject: "",
    build: () => design([newBlock("header"), newBlock("text", { text: "" })]),
  },
];

export function findTemplate(id: string): StarterTemplate | undefined {
  return STARTER_TEMPLATES.find((t) => t.id === id);
}
