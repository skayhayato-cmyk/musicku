// One recording often exists in several lengths (radio edit, album, video). Synced lyrics
// and audio only line up when their length matches the song the user picked.
export const SYNC_TOLERANCE_SEC = 4;

/** True when the lengths match, or when either one is unknown */
export function isSameVersion(candidateSec?: number | string, expectedSec?: number | string): boolean {
  const a = Number(candidateSec);
  const b = Number(expectedSec);
  if (!(a > 0) || !(b > 0)) return true;
  return Math.abs(a - b) <= SYNC_TOLERANCE_SEC;
}
