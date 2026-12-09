export async function register() {
  // firebase-admin can't load in the edge runtime.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { reportHeartbeat } = await import("@/features/telemetry/server/report");
    void reportHeartbeat("boot");
  } catch (err) {
    console.warn("[telemetry] boot hook failed", err);
  }
}
