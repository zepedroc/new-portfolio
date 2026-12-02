import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DynamicDrawUsage,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  Matrix4,
  NoColorSpace,
  NormalBlending,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
} from 'three';

import { ASTRONAUT, type Arm, type CrewModel, DOG, NEAR_ARM } from './crew-model';

/** The one accent colour. Keep in step with --turn-accent in index.css. */
const ACCENT: [number, number, number] = [1.0, 0.42, 0.16];

const FIELD_OF_VIEW = 30;
const MAX_PIXEL_RATIO = 2;

/** The glyphs the two are made of; the atlas is a grid of them. */
const GLYPHS = '01IXTHLUVYZKNAEF#$=+[]{}<>‡†¥µ¢§';
const ATLAS_COLUMNS = 8;
const ATLAS_ROWS = 4;
const ATLAS_CELL = 64;
/** How large a glyph is drawn, in cells: a little more than one, so neighbours nearly touch. */
const GLYPH_SIZE = 1.5;

/** How hard a glyph is pulled back to its place, and how much its motion is damped. */
const STIFFNESS = 58;
const DAMPING = 8.5;

/** The pointer pushes glyphs within this many cells of it. */
/** The pointer is over a figure when it is this close to where one of its glyphs belongs, in cells. */
const TOUCH_RADIUS = 2;
const PUSH_RADIUS = 8;
const PUSH_FORCE = 1200;
const DRAG_GAIN = 5;
const BURST_RADIUS = 38;
const BURST_SPEED = 260;

const INTRO_SECONDS = 1.15;

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uCell;
  uniform float uPixelRatio;
  uniform float uCameraDistance;
  uniform float uAlive;
  uniform vec2 uYaw;

  attribute vec3 aNormal;
  attribute float aBody;
  attribute float aSeed;
  attribute float aSize;
  attribute float aShade;
  attribute float aTint;
  attribute float aDelay;
  attribute float aHeat;

  varying float vLight;
  varying float vHeat;
  varying float vTint;
  varying float vGlyph;
  varying float vAlpha;

  float hash(float n) {
    return fract(sin(n * 127.1) * 43758.5453);
  }

  void main() {
    vec4 inView = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * inView;

    // The way the surface faces, turned as its figure is turned, lit from above the left shoulder.
    float yaw = aBody < 0.5 ? uYaw.x : (aBody < 1.5 ? uYaw.y : 0.0);
    float c = cos(yaw);
    float s = sin(yaw);
    vec3 normal = vec3(aNormal.x * c + aNormal.z * s, aNormal.y, aNormal.z * c - aNormal.x * s);
    normal = normalize(normalMatrix * normal);
    float lambert = max(dot(normal, normalize(vec3(-0.45, 0.6, 0.66))), 0.0);
    float light = aBody > 1.5 ? 1.0 : 0.38 + 1.0 * pow(lambert, 1.25);

    // The figures are solid: a glyph on the far side of one is hidden behind it. A glyph that has
    // been knocked loose glows, and shows wherever it is.
    float facing = dot(normal, normalize(-inView.xyz));
    float seen = aBody > 1.5 ? 1.0 : max(smoothstep(-0.3, 0.12, facing), aHeat);

    // Every glyph changes now and then, each at its own pace.
    float pace = 0.12 + aSeed * 0.8;
    float tick = floor(uTime * pace * uAlive + aSeed * 37.0);
    vGlyph = floor(hash(aSeed * 91.7 + tick) * 32.0);
    float twinkle = 0.8 + 0.2 * hash(aSeed * 13.3 + floor(uTime * 3.0 * uAlive + aSeed * 11.0));

    // Now and then a scan runs up the two of them.
    float sweep = mod(uTime - 5.0, 11.0) / 2.6;
    float scanAt = mix(-58.0, 58.0, sweep);
    float scan = aBody < 1.5 && sweep < 1.0 && uTime > 5.0 ? exp(-pow((position.y - scanAt) / 1.1, 2.0)) : 0.0;
    scan *= uAlive;

    vLight = aShade * light * twinkle + scan * 0.5;
    vHeat = clamp(aHeat + scan * 0.85, 0.0, 1.0);
    vTint = aTint;
    vAlpha = smoothstep(0.0, 0.45, uTime - aDelay) * seen;

    gl_PointSize = uCell * aSize * (1.0 + vHeat * 0.3) * uPixelRatio * (uCameraDistance / -inView.z);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform vec3 uAccent;

  varying float vLight;
  varying float vHeat;
  varying float vTint;
  varying float vGlyph;
  varying float vAlpha;

  void main() {
    vec2 cell = vec2(mod(vGlyph, ${ATLAS_COLUMNS}.0), floor(vGlyph / ${ATLAS_COLUMNS}.0));
    vec2 uv = (cell + gl_PointCoord) / vec2(${ATLAS_COLUMNS}.0, ${ATLAS_ROWS}.0);
    float ink = texture2D(uAtlas, uv).r;

    vec3 color = mix(vec3(1.0), uAccent, max(vHeat * 0.92, vTint));
    float alpha = ink * vAlpha * clamp(vLight + vHeat * 0.55, 0.0, 1.0);
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(color, alpha);
  }
`;

/** The font the glyphs are drawn in: the page's own monospace, in bold. */
const glyphFont = () =>
  `700 ${ATLAS_CELL * 0.78}px ${getComputedStyle(document.documentElement).getPropertyValue('--font-mono')}`;

/**
 * Have the glyphs' font loaded. A canvas draws with whatever is there at that instant: asked
 * for a font still on its way, it draws in the next one down the list and never looks again.
 */
export async function loadGlyphFont(): Promise<void> {
  await document.fonts.load(glyphFont(), GLYPHS).catch(() => {});
}

function drawAtlas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_COLUMNS * ATLAS_CELL;
  canvas.height = ATLAS_ROWS * ATLAS_CELL;
  const context = canvas.getContext('2d');
  if (!context) return canvas;

  context.fillStyle = '#000';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#fff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = glyphFont();
  Array.from(GLYPHS).forEach((glyph, index) => {
    const column = index % ATLAS_COLUMNS;
    const row = Math.floor(index / ATLAS_COLUMNS);
    context.fillText(glyph, (column + 0.5) * ATLAS_CELL, (row + 0.54) * ATLAS_CELL);
  });
  return canvas;
}

type Act = 'idle' | 'stroke';

/** What the astronaut does once the two have arrived, over and over. */
const ROUTINE: ReadonlyArray<{ act: Act; seconds: number }> = [
  { act: 'stroke', seconds: 6.6 },
  { act: 'idle', seconds: 5.5 },
];
const ROUTINE_SECONDS = ROUTINE.reduce((total, { seconds }) => total + seconds, 0);
const ROUTINE_STARTS = 3.6;
/** Reaching for the dog takes this long, and so does letting go; each stroke takes that long. */
const REACH_SECONDS = 0.9;
const STROKE_SECONDS = 1.3;

/** Which part of the routine is on at this time, and how far into it. */
function actAt(time: number): { act: Act; since: number; seconds: number } {
  let since = (time - ROUTINE_STARTS) % ROUTINE_SECONDS;
  if (time >= ROUTINE_STARTS) {
    for (const { act, seconds } of ROUTINE) {
      if (since < seconds) return { act, since, seconds };
      since -= seconds;
    }
  }
  return { act: 'idle', since: 0, seconds: 1 };
}

const smoothstep = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** How far the elbow folds in the plane of the picture when the arm reaches out, in radians. */
const ELBOW_FOLD = 0.12;

/** How the astronaut's arm is bent right now. Angles are anticlockwise, in radians. */
class ArmPose {
  readonly shoulderX: number;
  readonly shoulderY: number;
  /** Shoulder to elbow, and elbow to hand. */
  readonly half: number;
  /** The upper arm's turn about the shoulder, and the forearm's further turn about the elbow. */
  first = 0;
  second = 0;
  /** Where the elbow is, once the upper arm has turned. */
  elbowX: number;
  elbowY: number;
  /** How far the arm comes towards the viewer, in cells. */
  forward = 0;
  /** The way from the shoulder to the hand, and how much of the arm's length along it is hidden. */
  towardsX = 0;
  towardsY = -1;
  shorten = 0;
  /** How far back the elbow goes, per cell of arm between it and the nearer end. */
  back = 0;

  private readonly restAngle: number;
  private readonly restElbowX: number;
  private readonly restElbowY: number;

  constructor(arm: Arm) {
    [this.shoulderX, this.shoulderY] = arm.shoulder;
    this.half = arm.length / 2;
    this.restAngle = Math.atan2(arm.hand[1] - this.shoulderY, arm.hand[0] - this.shoulderX);
    this.restElbowX = (this.shoulderX + arm.hand[0]) / 2;
    this.restElbowY = (this.shoulderY + arm.hand[1]) / 2;
    this.elbowX = this.restElbowX;
    this.elbowY = this.restElbowY;
  }

  /**
   * Bend so that the hand is at a place, given as if the figure stood at rest.
   * @param amount 0 leaves the arm hanging, 1 puts the hand there.
   */
  reach(x: number, y: number, amount: number): void {
    const toX = x - this.shoulderX;
    const toY = y - this.shoulderY;
    const turn = Math.atan2(toY, toX) - this.restAngle;
    const swing = Math.atan2(Math.sin(turn), Math.cos(turn));

    // Seen from the front, an arm reaching down to one side is nearly straight: the elbow folds
    // only a little outwards...
    this.first = (swing - ELBOW_FOLD / 2) * amount;
    this.second = ELBOW_FOLD * amount;
    const fromX = this.restElbowX - this.shoulderX;
    const fromY = this.restElbowY - this.shoulderY;
    this.elbowX = this.shoulderX + fromX * Math.cos(this.first) - fromY * Math.sin(this.first);
    this.elbowY = this.shoulderY + fromX * Math.sin(this.first) + fromY * Math.cos(this.first);

    // ...and the rest of the bend goes backwards, away from the viewer, which shows as a shorter arm.
    const straight = this.half * 2 * Math.cos(ELBOW_FOLD / 2);
    const seen = Math.min(1, Math.max(0.55, Math.hypot(toX, toY) / straight));
    this.shorten = (1 - seen) * amount;
    this.back = Math.sqrt(1 - seen * seen) * amount;
    const towards = this.restAngle + swing * amount;
    this.towardsX = Math.cos(towards);
    this.towardsY = Math.sin(towards);
  }
}

interface Spring {
  value: number;
  speed: number;
}

/** Move a damped spring towards rest. */
function settle(spring: Spring, stiffness: number, damping: number, dt: number): void {
  spring.speed += (-stiffness * spring.value - damping * spring.speed) * dt;
  spring.value += spring.speed * dt;
}

/**
 * Draws the astronaut and the dog as glyphs adrift in space, and lets a pointer push them about.
 *
 * The world is in CSS pixels: the plane z = 0 fills the canvas exactly, and the two figures sit
 * on the stage, the middle part of the canvas left once the margin around it is taken off.
 */
export class CrewScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 1, 10000);
  private readonly group = new Group();
  private readonly geometry = new BufferGeometry();
  private readonly material: ShaderMaterial;
  private readonly atlas: CanvasTexture;

  private readonly position: Float32Array;
  private readonly velocity: Float32Array;
  private readonly origin: Float32Array;
  private readonly delay: Float32Array;
  private readonly heat: Float32Array;
  private readonly positionAttribute: BufferAttribute;
  private readonly heatAttribute: BufferAttribute;

  private frame = 0;
  private lastTick = 0;
  private time = 0;
  private width = 1;
  private height = 1;

  // The pointer, on the page and then among the glyphs (in cells).
  private pointerClient: { x: number; y: number } | null = null;
  private pointerLocal = new Vector3();
  private pointerSpeed = new Vector3();
  private pointerKnown = false;
  private pointerStrength = 0;
  private readonly inverse = new Matrix4();
  private readonly rayFrom = new Vector3();
  private readonly rayTo = new Vector3();

  // The astronaut drifts where it is pushed and comes back; the dog hops and wags.
  private readonly driftX: Spring = { value: 0, speed: 0 };
  private readonly driftY: Spring = { value: 0, speed: 0 };
  private readonly roll: Spring = { value: 0, speed: 0 };
  private readonly turn: Spring = { value: 0, speed: 0 };
  private readonly hop: Spring = { value: 0, speed: 0 };
  private readonly arm: ArmPose;
  private excitement = 0;
  private wagPhase = 0;
  private overAstronaut = false;
  private overDog = false;

  /**
   * @param still Draw the two at rest, once, with nothing moving: for people who ask for less motion.
   */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly model: CrewModel,
    private readonly still: boolean,
  ) {
    this.renderer = new WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      // Kept, so that a photograph of the page (for the page turn) finds the picture still there.
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);

    this.arm = new ArmPose(model.nearArm);

    const { count } = model;
    this.position = new Float32Array(count * 3);
    this.velocity = new Float32Array(count * 3);
    this.origin = new Float32Array(count * 3);
    this.delay = new Float32Array(count);
    this.heat = new Float32Array(count);
    this.scatter();

    this.positionAttribute = new BufferAttribute(this.position, 3).setUsage(DynamicDrawUsage);
    this.heatAttribute = new BufferAttribute(this.heat, 1).setUsage(DynamicDrawUsage);
    this.geometry.setAttribute('position', this.positionAttribute);
    this.geometry.setAttribute('aHeat', this.heatAttribute);
    this.geometry.setAttribute('aNormal', new BufferAttribute(model.normal, 3));
    this.geometry.setAttribute('aBody', new BufferAttribute(Float32Array.from(model.body), 1));
    this.geometry.setAttribute('aSeed', new BufferAttribute(model.seed, 1));
    this.geometry.setAttribute('aSize', new BufferAttribute(model.size, 1));
    this.geometry.setAttribute('aShade', new BufferAttribute(model.shade, 1));
    this.geometry.setAttribute('aTint', new BufferAttribute(model.tint, 1));
    this.geometry.setAttribute('aDelay', new BufferAttribute(this.delay, 1));

    this.atlas = new CanvasTexture(drawAtlas());
    this.atlas.flipY = false;
    this.atlas.colorSpace = NoColorSpace;
    this.atlas.generateMipmaps = true;
    this.atlas.minFilter = LinearMipmapLinearFilter;
    this.atlas.magFilter = LinearFilter;

    this.material = new ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uCell: { value: 1 },
        uPixelRatio: { value: 1 },
        uCameraDistance: { value: 1 },
        uAlive: { value: still ? 0 : 1 },
        uYaw: { value: [0, 0] },
        uAtlas: { value: this.atlas },
        uAccent: { value: ACCENT },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: NormalBlending,
    });

    const points = new Points(this.geometry, this.material);
    points.frustumCulled = false;
    this.group.add(points);
    this.scene.add(this.group);
  }

  /**
   * @param stageWidth Width of the part of the canvas the two figures stand in, in CSS pixels.
   * @param margin How far the canvas reaches beyond the stage on every side.
   */
  resize(stageWidth: number, stageHeight: number, margin: number): void {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    this.width = stageWidth + margin * 2;
    this.height = stageHeight + margin * 2;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(this.width, this.height, false);

    // The camera stands where the plane z = 0 fills the canvas, pixel for pixel.
    const distance = this.height / 2 / Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
    this.camera.aspect = this.width / this.height;
    this.camera.near = distance * 0.1;
    this.camera.far = distance * 4;
    this.camera.position.set(0, 0, distance);
    this.camera.updateProjectionMatrix();

    const cell = Math.min(stageWidth / this.model.columns, stageHeight / this.model.rows);
    this.group.scale.setScalar(cell);

    const { uniforms } = this.material;
    if (uniforms.uCell) uniforms.uCell.value = cell * GLYPH_SIZE;
    if (uniforms.uPixelRatio) uniforms.uPixelRatio.value = pixelRatio;
    if (uniforms.uCameraDistance) uniforms.uCameraDistance.value = distance;

    if (this.still) this.drawStill();
  }

  start(): void {
    if (this.still || this.frame) return;
    this.lastTick = performance.now();
    const tick = (now: number) => {
      this.frame = requestAnimationFrame(tick);
      // A tab that was away comes back with a long gap: do not let it throw the glyphs about.
      const dt = Math.min((now - this.lastTick) / 1000, 1 / 30);
      this.lastTick = now;
      this.step(dt);
      this.renderer.render(this.scene, this.camera);
    };
    this.frame = requestAnimationFrame(tick);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** The pointer is at this place on the page. */
  pointerAt(clientX: number, clientY: number): void {
    this.pointerClient = { x: clientX, y: clientY };
  }

  pointerGone(): void {
    this.pointerClient = null;
    this.pointerKnown = false;
    this.overAstronaut = false;
    this.overDog = false;
  }

  /** A shove from where the pointer is: everything near it is thrown outwards. */
  burst(clientX: number, clientY: number): void {
    if (this.still) return;
    this.pointerAt(clientX, clientY);
    this.locatePointer(0);
    const { x, y } = this.pointerLocal;
    const { model, position, velocity, heat } = this;

    // A press beside the two does nothing: it has to land on one of them. A mouse was already
    // found to be over one on the last frame; a finger arrives unannounced, so look for a glyph under it.
    let landed = this.pointerKnown && (this.overAstronaut || this.overDog);
    for (let i = 0; i < model.count && !landed; i++) {
      landed =
        (model.body[i] === ASTRONAUT || model.body[i] === DOG) &&
        Math.hypot((position[i * 3] ?? 0) - x, (position[i * 3 + 1] ?? 0) - y) < TOUCH_RADIUS * 1.5;
    }
    if (!landed) return;

    for (let i = 0; i < model.count; i++) {
      if (model.body[i] !== ASTRONAUT && model.body[i] !== DOG) continue;
      const dx = (position[i * 3] ?? 0) - x;
      const dy = (position[i * 3 + 1] ?? 0) - y;
      const distance = Math.hypot(dx, dy);
      if (distance > BURST_RADIUS) continue;
      const falloff = (1 - distance / BURST_RADIUS) ** 2;
      const speed = (BURST_SPEED * falloff) / Math.max(distance, 0.5);
      const seed = model.seed[i] ?? 0;
      velocity[i * 3] = (velocity[i * 3] ?? 0) + dx * speed;
      velocity[i * 3 + 1] = (velocity[i * 3 + 1] ?? 0) + dy * speed;
      velocity[i * 3 + 2] = (velocity[i * 3 + 2] ?? 0) + (seed - 0.5) * BURST_SPEED * falloff;
      heat[i] = Math.max(heat[i] ?? 0, falloff);
    }

    // The astronaut is knocked away and sent turning; the dog jumps.
    const [pivotX, pivotY] = model.astronautPivot;
    const awayX = pivotX - x;
    const awayY = pivotY - y;
    const away = Math.hypot(awayX, awayY);
    if (away < 48) {
      const push = (1 - away / 48) * 28;
      this.driftX.speed += (awayX / Math.max(away, 1)) * push;
      this.driftY.speed += (awayY / Math.max(away, 1)) * push;
      this.roll.speed += (awayX >= 0 ? -1 : 1) * (1 - away / 48) * 1.6;
    }
    const [dogX, dogY] = model.dogPivot;
    if (Math.hypot(dogX - x, dogY + 17 - y) < 36) {
      this.hop.speed += 30;
      this.excitement = 1;
    }
  }

  dispose(): void {
    this.stop();
    this.geometry.dispose();
    this.material.dispose();
    this.atlas.dispose();
    this.renderer.dispose();
  }

  /** Put every glyph where its arrival starts from, and say when each sets off. */
  private scatter(): void {
    const { model, origin, position, delay } = this;
    for (let i = 0; i < model.count; i++) {
      const seed = model.seed[i] ?? 0;
      const homeX = model.home[i * 3] ?? 0;
      const homeY = model.home[i * 3 + 1] ?? 0;
      const homeZ = model.home[i * 3 + 2] ?? 0;

      if (this.still || (model.body[i] !== ASTRONAUT && model.body[i] !== DOG)) {
        // Dust is where it is from the start; it only fades in.
        origin[i * 3] = homeX;
        origin[i * 3 + 1] = homeY;
        origin[i * 3 + 2] = homeZ;
        delay[i] = this.still ? -10 : seed * 1.2;
      } else {
        // The figures gather from close by, from the ground up.
        const angle = seed * 97.3;
        const reach = 6 + ((seed * 53.7) % 1) * 18;
        origin[i * 3] = homeX + Math.cos(angle) * reach;
        origin[i * 3 + 1] = homeY + Math.sin(angle) * reach * 0.7 - 5;
        origin[i * 3 + 2] = homeZ + (((seed * 31.1) % 1) - 0.5) * 40;
        const height = (homeY + model.rows / 2) / model.rows;
        delay[i] = 0.15 + height * 0.95 + ((seed * 17.9) % 1) * 0.35;
      }
      position[i * 3] = origin[i * 3] ?? 0;
      position[i * 3 + 1] = origin[i * 3 + 1] ?? 0;
      position[i * 3 + 2] = origin[i * 3 + 2] ?? 0;
    }
  }

  /** The two at rest, drawn once. */
  private drawStill(): void {
    const { uniforms } = this.material;
    if (uniforms.uTime) uniforms.uTime.value = 100;
    this.position.set(this.model.home);
    this.positionAttribute.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }

  /** Find where the pointer is among the glyphs, and how fast it moves there. */
  private locatePointer(dt: number): void {
    if (!this.pointerClient) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    // The pointer's place on the plane z = 0, and the line of sight through it.
    const x = (this.pointerClient.x - rect.left) * (this.width / rect.width) - this.width / 2;
    const y = this.height / 2 - (this.pointerClient.y - rect.top) * (this.height / rect.height);
    this.inverse.copy(this.group.matrixWorld).invert();
    this.rayFrom.copy(this.camera.position).applyMatrix4(this.inverse);
    this.rayTo.set(x, y, 0).applyMatrix4(this.inverse);
    const along = this.rayFrom.z / (this.rayFrom.z - this.rayTo.z);
    const localX = this.rayFrom.x + (this.rayTo.x - this.rayFrom.x) * along;
    const localY = this.rayFrom.y + (this.rayTo.y - this.rayFrom.y) * along;

    if (this.pointerKnown && dt > 0) {
      const blend = 1 - Math.exp(-dt * 18);
      const limit = 320;
      const speedX = Math.max(-limit, Math.min(limit, (localX - this.pointerLocal.x) / dt));
      const speedY = Math.max(-limit, Math.min(limit, (localY - this.pointerLocal.y) / dt));
      this.pointerSpeed.x += (speedX - this.pointerSpeed.x) * blend;
      this.pointerSpeed.y += (speedY - this.pointerSpeed.y) * blend;
    } else {
      this.pointerSpeed.set(0, 0, 0);
    }
    this.pointerLocal.set(localX, localY, 0);
    this.pointerKnown = true;
  }

  private step(dt: number): void {
    this.time += dt;
    const { time, model, position, velocity, origin, delay, heat } = this;
    const { uniforms } = this.material;

    // The whole scene sways a little by itself, which shows the two in the round.
    // Where the pointer is on the page does not turn it.
    this.group.rotation.set(Math.sin(time * 0.23) * 0.04, Math.sin(time * 0.31) * 0.16, 0);
    this.group.updateMatrixWorld(true);

    // The pointer only counts while it is over one of the two (as found on the last frame).
    this.locatePointer(dt);
    const overAstronaut = this.pointerKnown && this.overAstronaut;
    const overDog = this.pointerKnown && this.overDog;
    const pushing = overAstronaut || overDog;
    this.pointerStrength += ((pushing ? 1 : 0) - this.pointerStrength) * (1 - Math.exp(-dt * 8));
    const pointerX = this.pointerLocal.x;
    const pointerY = this.pointerLocal.y;
    const windX = pushing ? this.pointerSpeed.x : 0;
    const windY = pushing ? this.pointerSpeed.y : 0;
    let touchesAstronaut = false;
    let touchesDog = false;

    // The astronaut: afloat, and carried along by a pointer that sweeps through it.
    const [pivotX, pivotY] = model.astronautPivot;
    if (overAstronaut) {
      const reachX = (pointerX - pivotX) / 20;
      const reachY = (pointerY - pivotY) / 45;
      const near = Math.max(0, 1 - Math.hypot(reachX, reachY));
      if (near > 0) {
        this.driftX.speed += windX * near * 0.75 * dt;
        this.driftY.speed += windY * near * 0.75 * dt;
        this.roll.speed += ((pointerX - pivotX) * windY - (pointerY - pivotY) * windX) * near * 0.00045 * dt;
        this.turn.speed += windX * near * 0.011 * dt;
      }
    }
    settle(this.driftX, 7, 2.2, dt);
    settle(this.driftY, 7, 2.2, dt);
    settle(this.roll, 6, 2, dt);
    settle(this.turn, 6, 2.4, dt);

    // What the astronaut is up to: now and then it strokes the dog.
    const { act, since, seconds } = actAt(time);
    const stroking =
      act === 'stroke'
        ? smoothstep(0, REACH_SECONDS, since) * (1 - smoothstep(seconds - REACH_SECONDS, seconds, since))
        : 0;
    const strokePhase = act === 'stroke' ? (Math.max(0, since - REACH_SECONDS) * 2 * Math.PI) / STROKE_SECONDS : 0;
    // The hand runs back over the dog's head, lifts, and comes forward again.
    const travel = 0.5 - 0.5 * Math.cos(strokePhase);
    const lifted = Math.max(0, -Math.sin(strokePhase));
    const pressing = stroking * Math.max(0, Math.sin(strokePhase));

    // Busy with the dog, it stands still and leans over; otherwise it sways where it stands.
    const calm = 1 - 0.85 * stroking;
    const lean = stroking * 0.075;
    const [feetX, feetY] = model.feet;
    const fromFeetX = pivotX - feetX;
    const fromFeetY = pivotY - feetY;
    const leanX = fromFeetX * Math.cos(lean) - fromFeetY * Math.sin(lean) - fromFeetX;
    const leanY = fromFeetX * Math.sin(lean) + fromFeetY * Math.cos(lean) - fromFeetY;
    const floatX = pivotX + this.driftX.value + leanX + Math.sin(time * 0.37) * 0.5 * calm;
    const floatY = pivotY + this.driftY.value + leanY + 0.4 + Math.sin(time * 0.62) * 0.6 * calm;
    const roll = this.roll.value + lean + Math.sin(time * 0.45) * 0.022 * calm;
    const turn = this.turn.value + Math.sin(time * 0.29 + 1.3) * 0.14 * calm;
    const cosRoll = Math.cos(roll);
    const sinRoll = Math.sin(roll);
    const cosTurn = Math.cos(turn);
    const sinTurn = Math.sin(turn);
    const [collarX, collarY] = model.collar;
    const tilt = stroking * 0.17 + Math.sin(time * 0.5) * 0.02;

    // The arm goes to the dog's head, wherever leaning and drifting have left the shoulder.
    const pose = this.arm;
    const hop = Math.max(0, this.hop.value);
    const handX = model.strokeFrom[0] + (model.strokeTo[0] - model.strokeFrom[0]) * travel - floatX;
    const handY = model.strokeFrom[1] + (model.strokeTo[1] - model.strokeFrom[1]) * travel + lifted * 2.2 + hop - floatY;
    pose.reach(pivotX + handX * cosRoll + handY * sinRoll, pivotY - handX * sinRoll + handY * cosRoll, stroking);
    pose.forward = stroking;

    // The dog: seated, breathing, its tail going faster the nearer the pointer comes.
    const [dogX, dogY] = model.dogPivot;
    const [tailX] = model.tailBase;
    const [neckX, neckY] = model.neck;
    const thrill = Math.max(overDog ? 1 : 0, stroking);
    this.excitement += (thrill - this.excitement) * (1 - Math.exp(-dt * (thrill > this.excitement ? 5 : 0.9)));
    this.wagPhase += dt * (4.5 + this.excitement * 15);
    settle(this.hop, 90, 9, dt);
    const wag = 0.7 + this.excitement * 2.5;
    const breath = 1 + Math.sin(time * 1.7) * 0.007;
    // Stroked, the dog lifts its head into the hand, gives under it, and lays its ears back.
    const nod =
      Math.sin(time * 0.6) * 0.04 +
      (this.excitement - stroking) * Math.sin(time * 3.4) * 0.13 +
      stroking * 0.07 -
      pressing * 0.09;
    const earsBack = stroking * travel * (1 - lifted) * 1.8;
    const dogTurn = Math.sin(time * 0.33 + 0.6) * 0.1;
    const cosDog = Math.cos(dogTurn);
    const sinDog = Math.sin(dogTurn);

    if (uniforms.uTime) uniforms.uTime.value = time;
    if (uniforms.uYaw) uniforms.uYaw.value = [turn, dogTurn];

    const cool = Math.exp(-dt * 2.4);
    const strength = this.pointerStrength;

    for (let i = 0; i < model.count; i++) {
      const at = i * 3;
      const homeX = model.home[at] ?? 0;
      const homeY = model.home[at + 1] ?? 0;
      const homeZ = model.home[at + 2] ?? 0;
      const seed = model.seed[i] ?? 0;
      const body = model.body[i];

      // Where this glyph belongs right now.
      let targetX: number;
      let targetY: number;
      let targetZ: number;
      if (body === ASTRONAUT) {
        // First the joints: an arm about its shoulder and elbow, the helmet about the collar.
        let jointedX = homeX;
        let jointedY = homeY;
        let jointedZ = homeZ;
        const helmet = model.helmet[i] ?? 0;
        if (model.arm[i] === NEAR_ARM) {
          const along = model.along[i] ?? 0;
          // The turn comes on gradually below the shoulder, so the shoulder stays round.
          const upper = smoothstep(-2.5, 5, along);
          const fore = smoothstep(pose.half - 2, pose.half + 2, along);
          const first = pose.first * upper;
          let fromX = jointedX - pose.shoulderX;
          let fromY = jointedY - pose.shoulderY;
          jointedX = pose.shoulderX + fromX * Math.cos(first) - fromY * Math.sin(first);
          jointedY = pose.shoulderY + fromX * Math.sin(first) + fromY * Math.cos(first);
          if (fore > 0) {
            const second = pose.second * fore;
            fromX = jointedX - pose.elbowX;
            fromY = jointedY - pose.elbowY;
            jointedX = pose.elbowX + fromX * Math.cos(second) - fromY * Math.sin(second);
            jointedY = pose.elbowY + fromX * Math.sin(second) + fromY * Math.cos(second);
          }
          // The bend that goes backwards: the arm draws in towards the shoulder, the elbow recedes.
          const out = Math.max(
            0,
            (jointedX - pose.shoulderX) * pose.towardsX + (jointedY - pose.shoulderY) * pose.towardsY,
          );
          jointedX -= pose.towardsX * out * pose.shorten;
          jointedY -= pose.towardsY * out * pose.shorten;
          const fromEnd = Math.max(0, Math.min(along, pose.half * 2 - along));
          jointedZ += pose.forward * upper - pose.back * fromEnd;
        } else if (helmet > 0) {
          const angle = tilt * helmet;
          const fromX = jointedX - collarX;
          const fromY = jointedY - collarY;
          jointedX = collarX + fromX * Math.cos(angle) - fromY * Math.sin(angle);
          jointedY = collarY + fromX * Math.sin(angle) + fromY * Math.cos(angle);
        }

        // Then the whole figure: turned, tipped, and set where it floats.
        const x = jointedX - pivotX;
        const y = jointedY - pivotY;
        const turnedX = x * cosTurn + jointedZ * sinTurn;
        targetX = floatX + turnedX * cosRoll - y * sinRoll;
        targetY = floatY + turnedX * sinRoll + y * cosRoll;
        targetZ = jointedZ * cosTurn - x * sinTurn;
      } else if (body === DOG) {
        let x = homeX;
        let y = homeY - (model.ear[i] ?? 0) * earsBack;
        let z = homeZ;
        const head = model.head[i] ?? 0;
        if (head > 0) {
          const angle = nod * head;
          const fromNeckX = x - neckX;
          const fromNeckY = y - neckY;
          x = neckX + fromNeckX * Math.cos(angle) - fromNeckY * Math.sin(angle);
          y = neckY + fromNeckX * Math.sin(angle) + fromNeckY * Math.cos(angle);
        }
        const tail = model.tail[i] ?? 0;
        if (tail > 0) {
          const swing = Math.sin(this.wagPhase - tail * 1.6);
          y += (0.5 + 0.5 * swing) * wag * tail ** 1.4 * 2.2;
          z += swing * wag * tail * 2.4;
          x += (tailX - x) * 0.06 * wag * tail * (0.5 + 0.5 * swing);
        }
        const fromPivotX = x - dogX;
        targetX = dogX + fromPivotX * cosDog + z * sinDog;
        targetY = dogY + (y - dogY) * breath + hop;
        targetZ = z * cosDog - fromPivotX * sinDog;
      } else {
        targetX = homeX + Math.sin(time * 0.13 + seed * 40) * 3;
        targetY = homeY + Math.cos(time * 0.11 + seed * 31) * 3;
        targetZ = homeZ;
      }

      // Arriving: a glyph glides in from where it started, and glows as it lands.
      const sinceStart = (time - (delay[i] ?? 0)) / INTRO_SECONDS;
      if (sinceStart < 1) {
        const t = Math.max(0, sinceStart);
        const eased = 1 - (1 - t) ** 4;
        position[at] = (origin[at] ?? 0) + (targetX - (origin[at] ?? 0)) * eased;
        position[at + 1] = (origin[at + 1] ?? 0) + (targetY - (origin[at + 1] ?? 0)) * eased;
        position[at + 2] = (origin[at + 2] ?? 0) + (targetZ - (origin[at + 2] ?? 0)) * eased;
        if (body === ASTRONAUT || body === DOG) heat[i] = (1 - t) ** 1.5;
        continue;
      }

      let positionX = position[at] ?? 0;
      let positionY = position[at + 1] ?? 0;
      let positionZ = position[at + 2] ?? 0;
      let speedX = velocity[at] ?? 0;
      let speedY = velocity[at + 1] ?? 0;
      let speedZ = velocity[at + 2] ?? 0;

      let forceX = (targetX - positionX) * STIFFNESS - speedX * DAMPING;
      let forceY = (targetY - positionY) * STIFFNESS - speedY * DAMPING;
      let forceZ = (targetZ - positionZ) * STIFFNESS - speedZ * DAMPING;

      // Is the pointer over where this glyph belongs? Then it is over that figure.
      const figure = body === ASTRONAUT || body === DOG;
      if (figure && Math.abs(targetX - pointerX) < TOUCH_RADIUS && Math.abs(targetY - pointerY) < TOUCH_RADIUS) {
        if (body === ASTRONAUT) touchesAstronaut = true;
        else touchesDog = true;
      }

      let warmth = (heat[i] ?? 0) * cool;
      if (figure && strength > 0.01) {
        const dx = positionX - pointerX;
        const dy = positionY - pointerY;
        const distance = Math.hypot(dx, dy);
        if (distance < PUSH_RADIUS) {
          const falloff = (1 - distance / PUSH_RADIUS) ** 2 * strength;
          const away = PUSH_FORCE * falloff / Math.max(distance, 0.4);
          forceX += dx * away + windX * falloff * DRAG_GAIN;
          forceY += dy * away + windY * falloff * DRAG_GAIN;
          forceZ += (seed - 0.5) * PUSH_FORCE * falloff * 0.5;
          warmth = Math.max(warmth, falloff);
        }
      }
      heat[i] = warmth;

      speedX += forceX * dt;
      speedY += forceY * dt;
      speedZ += forceZ * dt;
      positionX += speedX * dt;
      positionY += speedY * dt;
      positionZ += speedZ * dt;

      position[at] = positionX;
      position[at + 1] = positionY;
      position[at + 2] = positionZ;
      velocity[at] = speedX;
      velocity[at + 1] = speedY;
      velocity[at + 2] = speedZ;
    }

    this.overAstronaut = touchesAstronaut;
    this.overDog = touchesDog;
    this.positionAttribute.needsUpdate = true;
    this.heatAttribute.needsUpdate = true;
  }
}
