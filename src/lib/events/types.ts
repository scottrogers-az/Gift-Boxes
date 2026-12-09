export type EventType =
  | "order.created"
  | "order.paid"
  | "order.fulfilled"
  | "order.refunded"
  | "order.cancelled"
  | "product.updated"
  | "inventory.changed"
  | "customer.created";

export type EventPayload = Record<string, unknown>;

export interface DomainEvent {
  id: string;
  type: EventType;
  payload: EventPayload;
  createdAt: string;
}
