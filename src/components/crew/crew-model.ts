/**
 * The astronaut and the dog as a cloud of glyphs.
 *
 * A small mask (one pixel per glyph cell) says where the two figures are. Each figure is blown
 * up into a solid: the further a cell is from the figure's edge, the thicker the figure is there.
 * The glyphs sit on the surface of that solid, front, back and sides, each knowing which way the
 * surface faces, so that the figures can be lit and turned like bodies and not like cut-outs.
 *
 * Units are cells; the origin is the middle of the mask, x to the right, y up, z towards the viewer.
 */

const MASK_URL = '/assets/crew-mask.png';

/** The glyphs the two are made of. */
export const GLYPHS = '01IXTHLUVYZKNAEF#$=+[]{}<>‡†¥µ¢§';

export const ASTRONAUT = 0;
export const DOG = 1;
const DUST = 2;

const NO_ARM = 0;
/** The astronaut's arm beside the dog: the one that moves. */
export const NEAR_ARM = 1;
const FAR_ARM = 2;

export interface Arm {
  shoulder: [number, number];
  hand: [number, number];
  /** Shoulder to hand, in cells; the elbow is half way. */
  length: number;
}

export interface CrewModel {
  count: number;
  /** Size of the mask, in cells. */
  columns: number;
  rows: number;
  /** Where each glyph rests: xyz per glyph. */
  home: Float32Array;
  /** Which way the surface faces at each glyph: xyz per glyph. */
  normal: Float32Array;
  /** ASTRONAUT, DOG or DUST. */
  body: Uint8Array;
  /** 0..1: how far along the dog's tail a glyph is. */
  tail: Float32Array;
  /** 0..1: how much a glyph belongs to the dog's head. */
  head: Float32Array;
  /** 0..1 from the base to the tips of the dog's ears. */
  ear: Float32Array;
  /** 0..1: how much a glyph belongs to the astronaut's helmet. */
  helmet: Float32Array;
  /** NEAR_ARM on the arm that moves, 0 elsewhere. */
  arm: Uint8Array;
  /** For a glyph on that arm: how far down the arm it is from the shoulder, in cells. */
  along: Float32Array;
  /** 0..1, random and fixed per glyph. */
  seed: Float32Array;
  /** Relative size of the glyph. */
  size: Float32Array;
  /** Relative brightness of the glyph. */
  shade: Float32Array;
  /** 0..1: how much of the accent colour a glyph always wears. */
  tint: Float32Array;
  /** The arm that moves. */
  nearArm: Arm;
  /** Where the astronaut's head turns, and where its feet stand. */
  collar: [number, number];
  feet: [number, number];
  /** A hand that strokes the dog's head travels from the first of these to the second. */
  strokeFrom: [number, number];
  strokeTo: [number, number];
  /** The points the figures move about. */
  astronautPivot: [number, number];
  dogPivot: [number, number];
  tailBase: [number, number];
  neck: [number, number];
}

/**
 * The joints of the two figures, measured on the mask as (column, row) on its 88 by 97 grid.
 * Measure them again if the mask is redrawn.
 */
export const RIG = {
  columns: 88,
  rows: 97,
  collar: [67, 21],
  feet: [67, 94],
  /** The helmet is a ball, and the visor the dark round of glass in it. */
  helmet: { centre: [67.7, 13.5], radius: 12.7 },
  visor: { centre: [66.5, 12.7], radius: 9.3 },
  /** The arms hang from row `top` to row `bottom`; each is cut from the body along a line. */
  armRows: { top: 24, elbow: 45, bottom: 59 },
  near: { shoulder: [54.5, 25.5], hand: [50, 55.5], cutAtTop: 57, cutAtElbow: 54 },
  far: { cutAtTop: 77, cutAtElbow: 80.5 },
  /** The dog's ears are the cells above this row. */
  earRow: 50,
  strokeFrom: [38.5, 51.5],
  strokeTo: [31.5, 48.5],
} as const;

const DUST_COUNT = 150;
const MIN_FIGURE_CELLS = 40;
/** How fast a figure thickens inland from its edge, and the most it thickens (half its depth). */
const SWELL = 2.6;
const ASTRONAUT_DEPTH = 10.5;
const DOG_DEPTH = 7;
/** Where the surface is steep, glyphs are added down the slope this far apart, in cells. */
const WALL_STEP = 1.3;
const VISOR_SHADE = 0.5;
const VISOR_TINT = 0.8;

/** A small seeded generator, so the cloud is the same on every visit. */
export function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Label the connected figures in the mask, largest first. Returns a label per cell, -1 outside. */
function labelFigures(inside: Uint8Array, columns: number, rows: number): { labels: Int32Array; sizes: number[] } {
  const found = new Int32Array(inside.length).fill(-1);
  const sizes: number[] = [];
  const queue: number[] = [];

  for (let start = 0; start < inside.length; start++) {
    if (!inside[start] || found[start] !== -1) continue;
    const label = sizes.length;
    let size = 0;
    found[start] = label;
    queue.push(start);
    while (queue.length > 0) {
      const at = queue.pop() as number;
      size++;
      const column = at % columns;
      const row = (at - column) / columns;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = column + dx;
          const y = row + dy;
          if (x < 0 || y < 0 || x >= columns || y >= rows) continue;
          const next = y * columns + x;
          if (inside[next] && found[next] === -1) {
            found[next] = label;
            queue.push(next);
          }
        }
      }
    }
    sizes.push(size);
  }

  // Renumber so that label 0 is the largest figure.
  const order = sizes.map((_, label) => label).sort((a, b) => (sizes[b] ?? 0) - (sizes[a] ?? 0));
  const rank = new Int32Array(sizes.length);
  order.forEach((label, position) => {
    rank[label] = position;
  });
  const labels = found.map((label) => (label === -1 ? -1 : (rank[label] ?? -1)));
  return { labels, sizes: order.map((label) => sizes[label] ?? 0) };
}

/** Distance from each inside cell to the nearest outside cell, in cells (two-pass chamfer). */
function distanceToEdge(inside: Uint8Array, columns: number, rows: number): Float32Array {
  const far = 1e6;
  const distance = new Float32Array(inside.length);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= columns || y >= rows ? 0 : (distance[y * columns + x] ?? 0));

  for (let i = 0; i < inside.length; i++) distance[i] = inside[i] ? far : 0;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const i = y * columns + x;
      if (!inside[i]) continue;
      distance[i] = Math.min(
        distance[i] ?? far,
        at(x - 1, y) + 1,
        at(x, y - 1) + 1,
        at(x - 1, y - 1) + Math.SQRT2,
        at(x + 1, y - 1) + Math.SQRT2,
      );
    }
  }
  for (let y = rows - 1; y >= 0; y--) {
    for (let x = columns - 1; x >= 0; x--) {
      const i = y * columns + x;
      if (!inside[i]) continue;
      distance[i] = Math.min(
        distance[i] ?? far,
        at(x + 1, y) + 1,
        at(x, y + 1) + 1,
        at(x + 1, y + 1) + Math.SQRT2,
        at(x - 1, y + 1) + Math.SQRT2,
      );
    }
  }
  return distance;
}

const smoothstep = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** One glyph of the cloud, before the cloud is packed into arrays. */
interface Glyph {
  home: [number, number, number];
  normal: [number, number, number];
  body: number;
  tail: number;
  head: number;
  ear: number;
  helmet: number;
  arm: number;
  along: number;
  seed: number;
  size: number;
  shade: number;
  tint: number;
}

/**
 * Build the cloud from the mask's pixels (RGBA, white where a figure is).
 * Returns null when the mask does not hold two figures.
 */
function buildCrew(pixels: Uint8ClampedArray, columns: number, rows: number): CrewModel | null {
  const inside = new Uint8Array(columns * rows);
  for (let i = 0; i < inside.length; i++) inside[i] = (pixels[i * 4] ?? 0) > 127 ? 1 : 0;

  const { labels, sizes } = labelFigures(inside, columns, rows);
  if ((sizes[1] ?? 0) < MIN_FIGURE_CELLS) return null;

  // Keep the two figures only: the astronaut is the larger one.
  for (let i = 0; i < inside.length; i++) if ((labels[i] ?? -1) > DOG) inside[i] = 0;

  // The rig was measured on a mask of one size; a mask of another size is the same picture, scaled.
  const scaleX = columns / RIG.columns;
  const scaleY = rows / RIG.rows;

  // Where things are, in cells from the middle of the mask.
  const xOf = (column: number) => column + 0.5 - columns / 2;
  const yOf = (row: number) => rows / 2 - row - 0.5;
  /** A point of the rig, as a place among the glyphs. */
  const place = ([column, row]: readonly [number, number]): [number, number] => [
    (column + 0.5) * scaleX - columns / 2,
    rows / 2 - (row + 0.5) * scaleY,
  ];

  // The astronaut's arms, cut from its body along a line from the shoulder down to the wrist.
  const armOf = new Uint8Array(inside.length);
  const cutAt = (row: number, atTop: number, atElbow: number) => {
    const t = Math.min(1, (row / scaleY - RIG.armRows.top) / (RIG.armRows.elbow - RIG.armRows.top));
    return (atTop + (atElbow - atTop) * t) * scaleX;
  };
  for (let row = Math.round(RIG.armRows.top * scaleY); row <= Math.round(RIG.armRows.bottom * scaleY); row++) {
    for (let column = 0; column < columns; column++) {
      const i = row * columns + column;
      if (!inside[i] || labels[i] !== ASTRONAUT) continue;
      if (column + 0.5 < cutAt(row, RIG.near.cutAtTop, RIG.near.cutAtElbow)) armOf[i] = NEAR_ARM;
      else if (column + 0.5 > cutAt(row, RIG.far.cutAtTop, RIG.far.cutAtElbow)) armOf[i] = FAR_ARM;
    }
  }

  // Each arm is rounded by itself, and the body without them, so an arm that lifts is whole.
  const distances = [NO_ARM, NEAR_ARM, FAR_ARM].map((arm) =>
    distanceToEdge(
      inside.map((cell, i) => (cell && armOf[i] === arm ? 1 : 0)),
      columns,
      rows,
    ),
  );

  // Half the thickness of the figure at each cell: it swells quickly at the edge, then levels off.
  const thickness = new Float32Array(inside.length);
  for (let i = 0; i < inside.length; i++) {
    if (!inside[i]) continue;
    const depth = labels[i] === ASTRONAUT ? ASTRONAUT_DEPTH : DOG_DEPTH;
    const distance = distances[armOf[i] ?? NO_ARM]?.[i] ?? 0;
    thickness[i] = Math.min(depth, SWELL * Math.sqrt(Math.max(distance - 0.5, 0)));
  }

  // The helmet is a ball. The mask shows it as a ring around an empty visor: the ring takes the
  // ball's thickness, and the visor is filled in as dark glass on the ball's face.
  const visor = new Uint8Array(inside.length);
  const [helmetX, helmetY] = place(RIG.helmet.centre);
  const [visorX, visorY] = place(RIG.visor.centre);
  const helmetRadius = RIG.helmet.radius * scaleX;
  const visorRadius = RIG.visor.radius * scaleX;
  const collar = place(RIG.collar);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const i = row * columns + column;
      const x = xOf(column);
      const y = yOf(row);
      if (y < collar[1]) continue;
      const fromCentre = Math.hypot(x - helmetX, y - helmetY);
      if (fromCentre >= helmetRadius) continue;
      const ball = Math.sqrt(helmetRadius * helmetRadius - fromCentre * fromCentre);
      if (inside[i] && labels[i] === ASTRONAUT) {
        thickness[i] = Math.max(thickness[i] ?? 0, ball);
      } else if (!inside[i] && Math.hypot(x - visorX, y - visorY) < visorRadius) {
        visor[i] = 1;
        thickness[i] = ball;
      }
    }
  }
  const thicknessAt = (column: number, row: number) =>
    column < 0 || row < 0 || column >= columns || row >= rows ? 0 : (thickness[row * columns + column] ?? 0);

  // The figures' boxes, to find the points they move about.
  const box = [ASTRONAUT, DOG].map(() => ({ left: columns, right: 0, top: rows, bottom: 0, sumX: 0, sumY: 0, cells: 0 }));
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const figure = box[labels[row * columns + column] ?? -1];
      if (!figure || !inside[row * columns + column]) continue;
      figure.left = Math.min(figure.left, column);
      figure.right = Math.max(figure.right, column);
      figure.top = Math.min(figure.top, row);
      figure.bottom = Math.max(figure.bottom, row);
      figure.sumX += column;
      figure.sumY += row;
      figure.cells++;
    }
  }
  const [astronautBox, dogBox] = box;
  if (!astronautBox || !dogBox) return null;

  // The dog's tail: the low, thin run of cells before its body rises.
  const dogColumnHeight = (column: number) => {
    let height = 0;
    for (let row = dogBox.top; row <= dogBox.bottom; row++) {
      if (inside[row * columns + column] && labels[row * columns + column] === DOG) height++;
    }
    return height;
  };
  let tailEnd = dogBox.left;
  while (tailEnd < dogBox.right && dogColumnHeight(tailEnd) < 5) tailEnd++;
  const tailLength = Math.max(1, tailEnd - dogBox.left);
  let tailRowSum = 0;
  let tailRowCount = 0;
  for (let row = dogBox.top; row <= dogBox.bottom; row++) {
    if (inside[row * columns + tailEnd - 1] && labels[row * columns + tailEnd - 1] === DOG) {
      tailRowSum += row;
      tailRowCount++;
    }
  }
  const tailRow = tailRowCount > 0 ? tailRowSum / tailRowCount : dogBox.bottom;

  // The dog's head: the top third or so, turning about the neck.
  const dogHeight = dogBox.bottom - dogBox.top + 1;
  const neckRow = dogBox.top + dogHeight * 0.34;
  let neckColumnSum = 0;
  let neckColumnCount = 0;
  for (let column = dogBox.left; column <= dogBox.right; column++) {
    if (inside[Math.round(neckRow) * columns + column] && labels[Math.round(neckRow) * columns + column] === DOG) {
      neckColumnSum += column;
      neckColumnCount++;
    }
  }
  const neckColumn = neckColumnCount > 0 ? neckColumnSum / neckColumnCount : (dogBox.left + dogBox.right) / 2;

  const nearShoulder = place(RIG.near.shoulder);
  const nearHand = place(RIG.near.hand);
  const nearArm: Arm = {
    shoulder: nearShoulder,
    hand: nearHand,
    length: Math.hypot(nearHand[0] - nearShoulder[0], nearHand[1] - nearShoulder[1]),
  };
  const earRow = RIG.earRow * scaleY;

  const random = randomFrom(20180201);
  const glyphs: Glyph[] = [];

  // Dust: a few stray glyphs adrift around the two, mostly behind them.
  for (let i = 0; i < DUST_COUNT; i++) {
    glyphs.push({
      home: [(random() - 0.5) * columns * 1.7, (random() - 0.5) * rows * 1.25, -55 + random() * 80],
      normal: [0, 0, 1],
      body: DUST,
      tail: 0,
      head: 0,
      ear: 0,
      helmet: 0,
      arm: NO_ARM,
      along: 0,
      seed: random(),
      size: 0.45 + random() * 0.4,
      shade: 0.25 + random() * 0.35,
      tint: 0,
    });
  }

  /** Put a glyph on the surface over a cell, at a depth, facing a way. */
  const addGlyph = (column: number, row: number, z: number, normal: [number, number, number]) => {
    const i = row * columns + column;
    const x = xOf(column);
    const y = yOf(row);
    const glass = visor[i] === 1;
    const figure = glass || labels[i] === ASTRONAUT ? ASTRONAUT : DOG;
    const glyph: Glyph = {
      home: [x, y, z],
      normal,
      body: figure,
      tail: 0,
      head: 0,
      ear: 0,
      helmet: 0,
      arm: NO_ARM,
      along: 0,
      seed: random(),
      size: 1,
      shade: glass ? VISOR_SHADE : 1,
      tint: glass ? VISOR_TINT : 0,
    };
    if (figure === DOG) {
      glyph.tail = column < tailEnd ? Math.min(1, (tailEnd - column) / tailLength) : 0;
      glyph.head = smoothstep(neckRow + 2.5, neckRow - 2.5, row);
      glyph.ear = smoothstep(earRow + 4, earRow - 1, row);
      // The collar crosses the neck at a slant, just below the jaw.
      const collarRow = neckRow + (column - neckColumn) * 0.38;
      if (Math.abs(row - collarRow) < 0.85 * scaleY) glyph.tint = 1;
    } else {
      glyph.helmet = smoothstep(collar[1] - 2, collar[1] + 2, y);
      if (armOf[i] === NEAR_ARM) {
        // How far down the arm this glyph is: its distance from the shoulder along the arm.
        glyph.arm = NEAR_ARM;
        glyph.along =
          ((x - nearShoulder[0]) * (nearHand[0] - nearShoulder[0]) +
            (y - nearShoulder[1]) * (nearHand[1] - nearShoulder[1])) /
          nearArm.length;
      }
    }
    glyphs.push(glyph);
  };

  // The figures, back to front: their backs, then their sides, then their fronts.
  const NEIGHBOURS: ReadonlyArray<[number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  const eachCell = (visit: (column: number, row: number, half: number) => void) => {
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const i = row * columns + column;
        if (inside[i] || visor[i]) visit(column, row, thickness[i] ?? 0);
      }
    }
  };
  const addFace = (front: boolean) =>
    eachCell((column, row, half) => {
      // The glass has no back worth drawing, and a thin edge is its own back.
      if (!front && (visor[row * columns + column] || half <= 0.6)) return;
      // The slope of the surface gives the way it faces.
      const slopeX = (thicknessAt(column + 1, row) - thicknessAt(column - 1, row)) / 2;
      const slopeY = (thicknessAt(column, row - 1) - thicknessAt(column, row + 1)) / 2;
      const length = Math.hypot(slopeX, slopeY, 1);
      addGlyph(column, row, front ? half : -half, [-slopeX / length, -slopeY / length, (front ? 1 : -1) / length]);
    });
  const addSides = () =>
    eachCell((column, row, half) => {
      // Where the figure drops away to a lower neighbour, glyphs go down the drop.
      let lowest = half;
      let towards: [number, number] = [0, 0];
      for (const [dx, dy] of NEIGHBOURS) {
        const beside = thicknessAt(column + dx, row + dy);
        if (beside < lowest) {
          lowest = beside;
          towards = [dx, -dy];
        }
      }
      if (half - lowest < WALL_STEP) return;
      for (let z = lowest === 0 ? 0 : lowest + WALL_STEP; z < half - WALL_STEP / 2; z += WALL_STEP) {
        for (const side of z === 0 ? [1] : [1, -1]) {
          const lean = z === 0 ? 0 : side * 0.35;
          const length = Math.hypot(1, lean);
          addGlyph(column, row, side * z, [towards[0] / length, towards[1] / length, lean / length]);
        }
      }
    });
  addFace(false);
  addSides();
  addFace(true);

  const count = glyphs.length;
  const pack = (pick: (glyph: Glyph) => number) => Float32Array.from(glyphs, pick);
  return {
    count,
    columns,
    rows,
    home: Float32Array.from(glyphs.flatMap((glyph) => glyph.home)),
    normal: Float32Array.from(glyphs.flatMap((glyph) => glyph.normal)),
    body: Uint8Array.from(glyphs, (glyph) => glyph.body),
    tail: pack((glyph) => glyph.tail),
    head: pack((glyph) => glyph.head),
    ear: pack((glyph) => glyph.ear),
    helmet: pack((glyph) => glyph.helmet),
    arm: Uint8Array.from(glyphs, (glyph) => glyph.arm),
    along: pack((glyph) => glyph.along),
    seed: pack((glyph) => glyph.seed),
    size: pack((glyph) => glyph.size),
    shade: pack((glyph) => glyph.shade),
    tint: pack((glyph) => glyph.tint),
    nearArm,
    collar,
    feet: place(RIG.feet),
    strokeFrom: place(RIG.strokeFrom),
    strokeTo: place(RIG.strokeTo),
    astronautPivot: [
      xOf(astronautBox.sumX / astronautBox.cells - 0.5),
      yOf(astronautBox.sumY / astronautBox.cells - 0.5),
    ],
    dogPivot: [xOf((dogBox.left + dogBox.right) / 2), yOf(dogBox.bottom)],
    tailBase: [xOf(tailEnd), yOf(tailRow)],
    neck: [xOf(neckColumn), yOf(neckRow)],
  };
}

export interface CrewMask {
  /** RGBA, white where a figure is. */
  pixels: Uint8ClampedArray;
  /** Size of the mask, in cells: one pixel is one cell. */
  columns: number;
  rows: number;
}

/** Fetch the mask the two figures are drawn in. */
export async function loadMask(): Promise<CrewMask | null> {
  const image = new Image();
  image.decoding = 'async';
  image.src = MASK_URL;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  return { pixels: data, columns: canvas.width, rows: canvas.height };
}

/** Fetch the mask and build the cloud from it. */
export async function loadCrew(): Promise<CrewModel | null> {
  const mask = await loadMask();
  return mask && buildCrew(mask.pixels, mask.columns, mask.rows);
}
