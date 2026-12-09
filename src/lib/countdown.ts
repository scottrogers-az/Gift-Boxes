/**
 * Format a countdown duration (in ms) as "2D:12H:47M:23S".
 * Leading zero units are dropped so short countdowns render as "47M:23S" or "23S".
 * Returns null when the duration is zero or negative (i.e. expired).
 */
export function formatCountdown(ms: number): string | null {
  if (!Number.isFinite(ms) || ms <= 0) return null;

  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => n.toString().padStart(2, "0");

  if (days > 0) return `${days}D:${pad(hours)}H:${pad(minutes)}M:${pad(seconds)}S`;
  if (hours > 0) return `${pad(hours)}H:${pad(minutes)}M:${pad(seconds)}S`;
  if (minutes > 0) return `${pad(minutes)}M:${pad(seconds)}S`;
  return `${pad(seconds)}S`;
}
