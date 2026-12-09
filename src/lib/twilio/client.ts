import "server-only";

import twilio, { type Twilio } from "twilio";

let _client: Twilio | null = null;

export function isTwilioConfigured(): boolean {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_FROM_NUMBER,
  );
}

export function getTwilio(): Twilio | null {
  if (!isTwilioConfigured()) return null;
  if (!_client) {
    _client = twilio(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN,
    );
  }
  return _client;
}

export function getTwilioFrom(): string | null {
  return process.env.TWILIO_FROM_NUMBER || null;
}
