// Offline fallback: real Jupiter Predict markets captured by
// scripts/jupiter-snapshot.mjs. Markets past their close time are dropped at read.
import SNAPSHOT from "./snapshot.json" with { type: "json" };

export const SNAPSHOT_AT = SNAPSHOT.capturedAt;

export function snapshotMarkets(now = Date.now()) {
  return SNAPSHOT.markets.filter((m) => !m.closeTime || m.closeTime > now);
}
