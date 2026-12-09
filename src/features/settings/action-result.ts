export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export function actionError(err: unknown, fallback = "Couldn't save. Try again."): { ok: false; error: string } {
  console.error(err);
  return { ok: false, error: fallback };
}
