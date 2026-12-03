/**
 * Geometry of the page turn, in page space: pixels, origin at the top-left of the sheet, y down.
 *
 * The sheet is peeled by a corner that follows a pointer. From the pointer we derive a curl
 * axis (a line), and everything past that line wraps around a cylinder and folds back over
 * the page. The shader in `sheet-renderer.ts` applies the same maths per vertex and per pixel.
 */

export interface Vec2 {
  x: number;
  y: number;
}

/** `forward` peels the bottom-right corner to the left; `backward` mirrors it. */
export type TurnSide = 'forward' | 'backward';

export interface CurlParams {
  /** A point on the curl axis. */
  origin: Vec2;
  /** Unit vector, perpendicular to the axis, pointing at the part of the sheet being lifted. */
  dir: Vec2;
  /** Radius of the cylinder the sheet wraps around. */
  radius: number;
}

export const cornerOf = (side: TurnSide, width: number, height: number): Vec2 =>
  side === 'forward' ? { x: width, y: height } : { x: 0, y: height };

const spineOf = (side: TurnSide, width: number, height: number): Vec2 =>
  side === 'forward' ? { x: 0, y: height } : { x: width, y: height };

/** Where the corner ends up when the sheet has left the screen. */
export const endOf = (side: TurnSide, width: number, height: number): Vec2 =>
  side === 'forward' ? { x: -width, y: height } : { x: 2 * width, y: height };

/**
 * A sheet bound at the spine can only reach so far: the corner stays inside the circle
 * around the bottom of the spine and the one around its top. Without this the sheet tears
 * away from the spine when it is dragged upwards.
 */
export function clampPointer(pointer: Vec2, side: TurnSide, width: number, height: number): Vec2 {
  const spine = spineOf(side, width, height);
  let point = { ...pointer };

  const reach = (centre: Vec2, radius: number) => {
    const dx = point.x - centre.x;
    const dy = point.y - centre.y;
    const length = Math.hypot(dx, dy);
    if (length > radius) {
      point = { x: centre.x + (dx / length) * radius, y: centre.y + (dy / length) * radius };
    }
  };

  reach(spine, width);
  reach({ x: spine.x, y: 0 }, Math.hypot(width, height));
  return point;
}

/** The curl that puts the sheet's corner under the pointer. */
export function curlFromPointer(
  pointer: Vec2,
  side: TurnSide,
  width: number,
  height: number,
  baseRadius: number,
): CurlParams {
  const corner = cornerOf(side, width, height);
  const dx = corner.x - pointer.x;
  const dy = corner.y - pointer.y;
  const pulled = Math.hypot(dx, dy);

  if (pulled < 0.5) {
    // At rest: put the axis just past the corner, so nothing is lifted.
    const outwards = side === 'forward' ? 1 : -1;
    return { origin: { x: corner.x + outwards, y: corner.y }, dir: { x: outwards, y: 0 }, radius: 0 };
  }

  const dir = { x: dx / pulled, y: dy / pulled };
  // A short pull makes a tight curl: the half cylinder cannot use more sheet than was pulled.
  const radius = Math.min(baseRadius, pulled / Math.PI);
  // Sheet between the axis and the corner: half the pull plus half of what the cylinder uses.
  const reach = (pulled + Math.PI * radius) / 2;

  return { origin: { x: corner.x - dir.x * reach, y: corner.y - dir.y * reach }, dir, radius };
}

/**
 * The path the corner takes when nobody is dragging it (a click on a link), for `progress`
 * in [0, 1]. It rises a little on the way, so the fold starts tilted and straightens out.
 */
export function autoPointer(progress: number, side: TurnSide, width: number, height: number): Vec2 {
  const corner = cornerOf(side, width, height);
  const end = endOf(side, width, height);
  const lift = Math.min(height * 0.24, width * 0.2);

  return clampPointer(
    {
      x: corner.x + (end.x - corner.x) * progress,
      y: height - lift * Math.sin(Math.PI * progress),
    },
    side,
    width,
    height,
  );
}

/** The curl is fuller in the middle of the turn than at either end. */
export const autoRadius = (progress: number, width: number): number =>
  width * 0.05 * (0.7 + 0.7 * Math.sin(Math.PI * progress));

/** How far the corner has travelled towards the end of the turn, in [0, 1]. */
export function progressOf(pointer: Vec2, side: TurnSide, width: number, height: number): number {
  const corner = cornerOf(side, width, height);
  const end = endOf(side, width, height);
  return Math.min(1, Math.max(0, (pointer.x - corner.x) / (end.x - corner.x)));
}
