export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 255);
}

/** Returns `base`, or `base-1`, `base-2`… until `isTaken` is false. */
export async function uniqueHandle(
  base: string,
  isTaken: (handle: string) => Promise<boolean>,
): Promise<string> {
  const root = slugify(base) || "item";
  if (!(await isTaken(root))) return root;
  for (let i = 1; i < 1000; i++) {
    const candidate = `${root}-${i}`;
    if (!(await isTaken(candidate))) return candidate;
  }
  return `${root}-${Date.now()}`;
}

export function newId(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 16);
}
