import type { MinorUnits } from "@/lib/money";
import type { IsoDateTime } from "@/features/shared/types";

export type TaxMode = "none" | "stripe_automatic";

export interface TaxSettings {
  mode: TaxMode;
  pricesIncludeTax: boolean;
  chargeTaxOnShipping: boolean;
  updatedAt: IsoDateTime | null;
}

export interface TaxLine {
  title: string;
  /** Decimal rate, e.g. 0.1 for 10%. */
  rate: number;
  amount: MinorUnits;
}
