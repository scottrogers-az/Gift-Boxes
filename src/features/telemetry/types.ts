export interface HeartbeatPayload {
  instanceId: string;
  ownerEmail: string | null;
  version: string;
  platform: string;
  productCount?: number;
  orderCount?: number;
  firstBoot?: boolean;
}
