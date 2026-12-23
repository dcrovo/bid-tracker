/**
 * The orbit is a large circle on the left. The further a bid is from its edge, the
 * more days are left. Square roots give the coming days more room than the far ones.
 */
export const HEIGHT = 510;
const CENTER = { x: -420, y: HEIGHT / 2 };
export const EDGE = 590;
const FIRST_RADIUS = EDGE + 8;
/** Room at the right for the name of the furthest bid. */
const NAME_ROOM = 350;
export const HORIZON_DAYS = 30;

export const CENTER_X = CENTER.x;
export const CENTER_Y = CENTER.y;

export function radiusOf(days: number, width: number): number {
  const reach = width - CENTER.x - FIRST_RADIUS - NAME_ROOM;
  const share = Math.min(Math.max(days, 0), HORIZON_DAYS) / HORIZON_DAYS;
  return FIRST_RADIUS + reach * Math.sqrt(share);
}

/** Where the circle for those days crosses that height. */
export function crossing(days: number, y: number, width: number): number {
  const radius = radiusOf(days, width);
  return Math.sqrt(radius ** 2 - (y - CENTER.y) ** 2) + CENTER.x;
}

/** The diameter of a bid's mark: its area grows with the value. */
export function sizeOf(value: number | null): number {
  const LARGE = 2_600_000_000;
  return Math.round(14 + 22 * Math.sqrt(Math.min((value ?? 0) / LARGE, 1)));
}
