import * as THREE from 'three';

import type { CurlParams } from './curl';

/** Accent colour of the sheet's glow, as sRGB components in [0, 1]. Keep in step with `--turn-accent`. */
const ACCENT: [number, number, number] = [1.0, 0.42, 0.16];

const SHARED_GLSL = /* glsl */ `
  uniform vec2 uSize;
  uniform vec2 uOrigin;
  uniform vec2 uDir;
  uniform float uRadius;

  const float PI = 3.141592653589793;

  // Page space: pixels, origin at the top-left, y down.
  vec2 pageOf(vec2 uvCoord) {
    return vec2(uvCoord.x, 1.0 - uvCoord.y) * uSize;
  }
`;

const SHEET_VERTEX = /* glsl */ `
  ${SHARED_GLSL}
  varying vec2 vUv;
  varying vec3 vWorld;

  void main() {
    vUv = uv;
    vec2 p = pageOf(uv);
    float radius = max(uRadius, 0.0001);
    float s = dot(p - uOrigin, uDir);

    vec3 bent = vec3(p, 0.0);
    if (s > 0.0) {
      vec2 onAxis = p - uDir * s;
      if (s < PI * radius) {
        float theta = s / radius;
        bent = vec3(onAxis + uDir * (radius * sin(theta)), radius * (1.0 - cos(theta)));
      } else {
        bent = vec3(onAxis - uDir * (s - PI * radius), 2.0 * radius);
      }
    }

    vec3 world = vec3(bent.x - uSize.x * 0.5, uSize.y * 0.5 - bent.y, bent.z);
    vWorld = world;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const SHEET_FRAGMENT = /* glsl */ `
  ${SHARED_GLSL}
  uniform sampler2D uTex;
  uniform vec3 uAccent;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vWorld;

  float gridLines(vec2 p, float cell) {
    vec2 g = p / cell;
    vec2 width = fwidth(g) * 1.1;
    vec2 dist = abs(fract(g - 0.5) - 0.5);
    vec2 lines = 1.0 - smoothstep(vec2(0.0), width, dist);
    return max(lines.x, lines.y);
  }

  void main() {
    vec2 p = pageOf(vUv);
    float radius = max(uRadius, 0.0001);
    float s = dot(p - uOrigin, uDir);
    float theta = clamp(s / radius, 0.0, PI);

    // Normal of the printed side, in world space (y is flipped against page space).
    vec3 normal = vec3(-uDir.x * sin(theta), uDir.y * sin(theta), cos(theta));
    vec3 view = normalize(cameraPosition - vWorld);
    float facing = dot(normal, view);

    vec3 ink = texture2D(uTex, vUv).rgb;
    float lifted = smoothstep(0.0, 0.25, theta);
    float presence = smoothstep(0.0, 6.0, uRadius);
    vec3 color;

    if (facing >= 0.0) {
      // Printed side: the page itself, dimming as it turns away from the viewer.
      float shade = mix(1.0, 0.16 + 0.84 * pow(facing, 0.8), lifted);
      color = ink * shade;
      color += uAccent * pow(1.0 - facing, 5.0) * 0.55 * lifted;

      // Shadow the folded-over part casts on the part still lying flat.
      vec2 above = p + uDir * (PI * radius - 2.0 * s);
      float outside = max(max(-above.x, above.x - uSize.x), max(-above.y, above.y - uSize.y));
      float blur = 2.6 * radius + 0.001;
      float shadowed = (1.0 - smoothstep(-0.15 * blur, blur, outside)) * step(s, 0.0);
      color *= 1.0 - 0.5 * shadowed * presence;
    } else {
      // Back of the sheet: dark glass with a luminous grid and the page showing through.
      float back = -facing;
      float onCylinder = step(s, PI * radius);
      float along = max(s - PI * radius, 0.0);
      float fresnel = pow(1.0 - back, 2.5);

      float grid = gridLines(p, 48.0);
      float fineGrid = gridLines(p, 12.0);
      float streak = exp(-pow((theta - 2.05) / 0.27, 2.0)) * onCylinder;
      float crest = exp(-pow((theta - 2.8) / 0.13, 2.0)) * onCylinder;

      // A band of light that sweeps along the sheet.
      float sweep = fract(uTime * 0.22);
      float band = exp(-pow((fract(along / uSize.x - sweep + 1.0) - 0.5) / 0.035, 2.0));

      color = vec3(0.020, 0.024, 0.032) + ink * 0.075;
      color += uAccent * (grid * (0.20 + 0.55 * fresnel) + fineGrid * 0.035);
      color += uAccent * grid * band * 0.55;
      color += vec3(0.88, 0.94, 1.0) * (streak * 0.42 + crest * 0.22);
      color += uAccent * fresnel * 0.4;
      color *= 1.0 - 0.4 * smoothstep(0.0, uSize.x * 0.9, along);
    }

    // The rim of the sheet catches the light wherever it is off the page.
    vec2 toEdge = min(p, uSize - p);
    float edge = min(toEdge.x, toEdge.y);
    float off = smoothstep(0.0, 0.06, theta);
    float rim = 1.0 - smoothstep(0.0, 1.6, edge);
    float halo = exp(-edge / 7.0);
    color += (uAccent * (rim * 1.1 + halo * 0.28) + rim * 0.35) * off;

    gl_FragColor = vec4(color, 1.0);
  }
`;

/** Drawn on the page underneath: the sheet's shadow, and the light that spills from under it. */
const UNDER_FRAGMENT = /* glsl */ `
  ${SHARED_GLSL}
  uniform vec3 uAccent;
  varying vec2 vUv;

  void main() {
    vec2 p = pageOf(vUv);
    float radius = max(uRadius, 0.0001);
    float s = dot(p - uOrigin, uDir);
    float presence = smoothstep(0.0, 6.0, uRadius);
    float revealed = step(0.0, s);

    float glow = exp(-s / (1.5 * radius)) * revealed * 0.22 * presence;
    float shadow = exp(-s / (3.2 * radius)) * revealed * 0.62 * presence;

    // Premultiplied: rgb adds light, alpha darkens what is below.
    gl_FragColor = vec4(uAccent * glow, shadow);
  }
`;

const UNDER_VERTEX = /* glsl */ `
  uniform vec2 uSize;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 world = vec3((uv.x - 0.5) * uSize.x, (uv.y - 0.5) * uSize.y, 0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const FIELD_OF_VIEW = 26;

/**
 * Draws one sheet, textured with a snapshot of the page, on a transparent canvas laid over
 * the viewport. Lying flat, the sheet lines up with the page pixel for pixel.
 */
export class SheetRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 1, 10);
  private readonly uniforms = {
    uSize: { value: new THREE.Vector2(1, 1) },
    uOrigin: { value: new THREE.Vector2(0, 0) },
    uDir: { value: new THREE.Vector2(1, 0) },
    uRadius: { value: 0 },
    uTex: { value: null as THREE.Texture | null },
    uAccent: { value: new THREE.Vector3(...ACCENT) },
    uTime: { value: 0 },
  };
  private texture: THREE.CanvasTexture | null = null;
  private readonly startedAt = performance.now();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    // The snapshot is already in display colours: pass it through untouched.
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

    const geometry = new THREE.PlaneGeometry(1, 1, 220, 140);

    const under = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: UNDER_VERTEX,
        fragmentShader: UNDER_FRAGMENT,
        blending: THREE.NoBlending,
        depthTest: false,
        depthWrite: false,
      }),
    );
    under.renderOrder = -1;
    under.frustumCulled = false;

    const sheet = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: SHEET_VERTEX,
        fragmentShader: SHEET_FRAGMENT,
        blending: THREE.NoBlending,
        side: THREE.DoubleSide,
      }),
    );
    sheet.frustumCulled = false;

    this.scene.add(under, sheet);
  }

  /**
   * Match the camera to the sheet's size in CSS pixels, and the canvas to its size in the
   * screen's pixels, so that one pixel of the photograph lands on one pixel of the screen.
   */
  resize(width: number, height: number, pixelWidth: number, pixelHeight: number): void {
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(pixelWidth, pixelHeight, false);
    this.uniforms.uSize.value.set(width, height);

    // Place the camera so that the plane z = 0 fills the viewport exactly.
    const distance = height / 2 / Math.tan(THREE.MathUtils.degToRad(FIELD_OF_VIEW / 2));
    this.camera.aspect = width / height;
    this.camera.near = distance * 0.1;
    this.camera.far = distance * 2.5;
    this.camera.position.set(0, 0, distance);
    this.camera.updateProjectionMatrix();
  }

  setSnapshot(snapshot: HTMLCanvasElement): void {
    this.texture?.dispose();
    const texture = new THREE.CanvasTexture(snapshot);
    texture.colorSpace = THREE.NoColorSpace;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.texture = texture;
    this.uniforms.uTex.value = texture;
  }

  setCurl(curl: CurlParams): void {
    this.uniforms.uOrigin.value.set(curl.origin.x, curl.origin.y);
    this.uniforms.uDir.value.set(curl.dir.x, curl.dir.y);
    this.uniforms.uRadius.value = curl.radius;
  }

  render(): void {
    this.uniforms.uTime.value = (performance.now() - this.startedAt) / 1000;
    this.renderer.render(this.scene, this.camera);
  }

  clear(): void {
    this.renderer.clear();
  }

  dispose(): void {
    this.texture?.dispose();
    this.renderer.dispose();
  }
}
