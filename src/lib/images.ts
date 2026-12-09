// Mirrors `images.remotePatterns` in next.config.ts. Other hosts render unoptimized, so
// `/_next/image` never fetches arbitrary URLs on the server's behalf.
const OPTIMIZED_HOSTS = [/^firebasestorage\.googleapis\.com$/, /\.firebasestorage\.app$/];

export function isOptimizableImage(src: string): boolean {
  if (src.startsWith("/")) return !src.startsWith("//");
  try {
    const url = new URL(src);
    return url.protocol === "https:" && OPTIMIZED_HOSTS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
}

/** Spread into `next/image`: `<Image {...imageProps(src)} alt="" … />`. */
export function imageProps(src: string): { src: string; unoptimized: boolean } {
  return { src, unoptimized: !isOptimizableImage(src) };
}
