import type { MinorUnits } from "@/lib/money";
import type { IsoDateTime } from "@/features/shared/types";

export interface SalesSummary {
  currencyCode: string;
  totalSales: MinorUnits;
  ordersCount: number;
  averageOrderValue: MinorUnits;
  from: IsoDateTime;
  to: IsoDateTime;
}

export interface DailyMetric {
  /** YYYY-MM-DD in the store timezone. */
  date: string;
  sales: MinorUnits;
  ordersCount: number;
  visitors: number;
}
