export const REVIEW_DELAY_OPTIONS = [3, 7, 14, 21, 30] as const;

export interface ReviewRequestSettings {
  enabled: boolean;
  /** Days after an order is fulfilled. */
  delayDays: number;
  /** Publish reviews from verified buyers straight away instead of holding them for moderation. */
  autoApprove: boolean;
  /** Only email customers subscribed to marketing (everyone else who hasn't unsubscribed otherwise). */
  onlySubscribers: boolean;
}

export const REVIEW_REQUEST_DEFAULTS: ReviewRequestSettings = {
  enabled: false,
  delayDays: 7,
  autoApprove: false,
  onlySubscribers: false,
};

export function normalizeReviewRequestSettings(
  raw: unknown
): ReviewRequestSettings {
  const r = (raw ?? {}) as Record<string, unknown>;
  const delay = Number(r.delayDays);
  return {
    enabled: r.enabled === true,
    delayDays: (REVIEW_DELAY_OPTIONS as readonly number[]).includes(delay)
      ? delay
      : REVIEW_REQUEST_DEFAULTS.delayDays,
    autoApprove: r.autoApprove === true,
    onlySubscribers: r.onlySubscribers === true,
  };
}
