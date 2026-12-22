import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { TimeOfDay } from "./difficulty";
import { isLego, type BoxDef, type MapDef, type MatKind } from "./mapkit";
import { rand } from "./math";
import { createMaterials, letterTexture, TILE, windowTexture, type MaterialSet } from "./textures";
import type { Quality } from "./types";

interface Preset {
  top: number; horizon: number; ground: number; cloud: number; cloudAmt: number; stars: number;
  sun: number; sunInt: number; sunDir: [number, number, number];
  hemiSky: number; hemiGround: number; hemiInt: number;
  fog: number; fogNear: number; fogFar: number;
  lamp: number; exposure: number; env: number; lit: boolean;
}

const PRESETS: Record<TimeOfDay, Preset> = {
  noon: {
    top: 0x3672c9, horizon: 0xc9def0, ground: 0x8e7656, cloud: 0xffffff, cloudAmt: 0.75, stars: 0,
    sun: 0xfff0d6, sunInt: 3.1, sunDir: [0.45, 0.8, 0.36], hemiSky: 0xbcd6ff, hemiGround: 0x9c7d58, hemiInt: 1.05,
    fog: 0xd5cab4, fogNear: 50, fogFar: 210, lamp: 5, exposure: 1.0, env: 0.55, lit: false,
  },
  golden: {
    top: 0x4a6cb0, horizon: 0xffd29a, ground: 0x7a5a3c, cloud: 0xffe2bd, cloudAmt: 0.8, stars: 0,
    sun: 0xffbd74, sunInt: 3.5, sunDir: [0.72, 0.46, 0.3], hemiSky: 0xd9c8ff, hemiGround: 0x8a623e, hemiInt: 0.85,
    fog: 0xdab58c, fogNear: 45, fogFar: 190, lamp: 8, exposure: 1.02, env: 0.5, lit: false,
  },
  sunset: {
    top: 0x2a2d66, horizon: 0xff8656, ground: 0x4c352c, cloud: 0xff9d8a, cloudAmt: 0.9, stars: 0.15,
    sun: 0xff8a52, sunInt: 2.9, sunDir: [-0.78, 0.32, 0.3], hemiSky: 0x9484c4, hemiGround: 0x70503e, hemiInt: 1.0,
    fog: 0xa8726a, fogNear: 40, fogFar: 170, lamp: 18, exposure: 1.1, env: 0.45, lit: true,
  },
  night: {
    top: 0x040814, horizon: 0x1b2946, ground: 0x0c0a08, cloud: 0x26334f, cloudAmt: 0.6, stars: 1,
    sun: 0x9db9ff, sunInt: 1.35, sunDir: [-0.42, 0.78, -0.36], hemiSky: 0x52689c, hemiGround: 0x2a2018, hemiInt: 1.15,
    fog: 0x121b30, fogNear: 30, fogFar: 150, lamp: 34, exposure: 1.25, env: 0.3, lit: true,
  },
};

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FRAG = /* glsl */ `
uniform vec3 top; uniform vec3 horizon; uniform vec3 ground; uniform vec3 cloud;
uniform vec3 sunDir; uniform vec3 sunColor; uniform float stars; uniform float cloudAmt;
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = h > 0.0 ? mix(horizon, top, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(horizon, ground, clamp(-h * 5.0, 0.0, 1.0));
  float s = max(dot(d, sunDir), 0.0);
  col += sunColor * (pow(s, 900.0) * 6.0 + pow(s, 16.0) * 0.22);
  if (h > 0.0) {
    vec2 uv = d.xz / (h + 0.22) * 1.5;
    float c = smoothstep(0.48, 0.82, fbm(uv + 2.7));
    col = mix(col, cloud, c * smoothstep(0.0, 0.18, h) * cloudAmt);
    if (stars > 0.0) {
      vec2 g = floor(vec2(atan(d.z, d.x) * 260.0, h * 420.0));
      float r = hash(g);
      if (r > 0.9965) col += vec3(stars * (r - 0.9965) * 260.0) * smoothstep(0.03, 0.2, h) * (1.0 - c);
    }
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function boxGeometry(b: BoxDef, tile: number) {
  const w = b.x2 - b.x1;
  const d = b.z2 - b.z1;
  const g = new THREE.BoxGeometry(w, b.h, d);
  if (tile > 0) {
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const sizes = [[d, b.h], [d, b.h], [w, d], [w, d], [w, b.h], [w, b.h]];
    for (let f = 0; f < 6; f++) {
      for (let v = 0; v < 4; v++) {
        const i = f * 4 + v;
        uv.setXY(i, (uv.getX(i) * sizes[f][0]) / tile, (uv.getY(i) * sizes[f][1]) / tile);
      }
    }
  }
  g.translate((b.x1 + b.x2) / 2, b.y + b.h / 2, (b.z1 + b.z2) / 2);
  return g;
}

export class World {
  readonly scene = new THREE.Scene();
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  readonly sunDir = new THREE.Vector3(0.4, 0.8, 0.3).normalize();
  timeOfDay: TimeOfDay = "noon";
  map: MapDef | null = null;
  private lamps: THREE.PointLight[] = [];
  private lampBudget = 5;
  private bulbs: THREE.MeshBasicMaterial;
  private skyMat: THREE.ShaderMaterial;
  private sky: THREE.Mesh;
  private windowMat: THREE.MeshStandardMaterial;
  private winDay: THREE.Texture;
  private winNight: THREE.Texture;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private mats: MaterialSet;
  private shared: { dispose(): void }[] = [];
  private baseGeos: THREE.BufferGeometry[] = [];
  private mapGroup = new THREE.Group();
  private mapGeos: THREE.BufferGeometry[] = [];
  private mapDisposables: { dispose(): void }[] = [];

  constructor(private renderer: THREE.WebGLRenderer, quality: Quality) {
    this.mats = createMaterials(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
    const scene = this.scene;
    scene.add(this.mapGroup);

    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, ground: { value: new THREE.Color() },
        cloud: { value: new THREE.Color() }, sunDir: { value: this.sunDir }, sunColor: { value: new THREE.Color() },
        stars: { value: 0 }, cloudAmt: { value: 0.7 },
      },
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 16), this.skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1;
    scene.add(this.sky);

    scene.add(this.hemi);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    sc.left = -56; sc.right = 56; sc.top = 56; sc.bottom = -56; sc.near = 1; sc.far = 170;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.035;
    scene.add(this.sun, this.sun.target);
    this.setQuality(quality);

    this.winDay = windowTexture(false);
    this.winNight = windowTexture(true);
    this.windowMat = new THREE.MeshStandardMaterial({
      map: this.winDay, roughness: 0.25, metalness: 0.3, emissive: 0xffffff, emissiveMap: this.winNight, emissiveIntensity: 0,
    });
    this.bulbs = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, 1.2) });
    this.shared.push(this.skyMat, this.windowMat, this.bulbs, this.winDay, this.winNight);
    this.buildBase();
    this.buildSkyline();
    this.setTimeOfDay("noon");
  }

  // ───────────────────────────── shared scenery ─────────────────────────────

  private baseMesh(geo: THREE.BufferGeometry, mat: THREE.Material, cast = false, receive = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = receive;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    this.scene.add(m);
    this.baseGeos.push(geo);
    return m;
  }

  private buildBase() {
    const g = new THREE.PlaneGeometry(180, 180);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 180) / 6, (uv.getY(i) * 180) / 6);
    g.rotateX(-Math.PI / 2);
    this.baseMesh(g, this.mats.ground, false, true);

    // Palm trees beyond the walls
    const trunk = new THREE.MeshStandardMaterial({ color: 0x7a5a38, roughness: 1 });
    const leaf = new THREE.MeshStandardMaterial({ color: 0x4f7a35, roughness: 0.85, side: THREE.DoubleSide });
    this.shared.push(trunk, leaf);
    const trunks: THREE.BufferGeometry[] = [];
    const leaves: THREE.BufferGeometry[] = [];
    const spots: [number, number][] = [[-44, 28], [44, 30], [-43, -26], [45, -10], [-20, -42], [22, -43], [12, 43], [-25, 44], [46, 12], [-46, 4], [30, 42], [-36, -41]];
    for (const [x, z] of spots) {
      const height = rand(9, 12);
      trunks.push(new THREE.CylinderGeometry(0.18, 0.32, height, 8).translate(x, height / 2, z));
      for (let i = 0; i < 9; i++) {
        const lg = new THREE.ConeGeometry(0.55, 4.2, 4, 1);
        lg.scale(1, 1, 0.12);
        lg.translate(0, 2.1, 0);
        lg.rotateZ(rand(1.2, 1.9));
        lg.rotateY((i / 9) * Math.PI * 2 + rand(-0.2, 0.2));
        lg.translate(x, height, z);
        leaves.push(lg);
      }
    }
    const t = mergeGeometries(trunks)!;
    const l = mergeGeometries(leaves)!;
    [...trunks, ...leaves].forEach((gg) => gg.dispose());
    this.baseMesh(t, trunk, true, false);
    this.baseMesh(l, leaf, true, false);
  }

  private buildSkyline() {
    const colors = [0xb89a72, 0xa88663, 0xc7ad88, 0x96755a];
    const mats = colors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 }));
    mats.forEach((m) => this.shared.push(m));
    const groups: THREE.BufferGeometry[][] = colors.map(() => []);
    const windows: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2 + rand(-0.04, 0.04);
      const r = rand(58, 90);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const w = rand(6, 13), d = rand(6, 13), h = rand(6, 17);
      groups[i % colors.length].push(new THREE.BoxGeometry(w, h, d).translate(x, h / 2, z));
      if (i % 7 === 0) groups[(i + 1) % colors.length].push(new THREE.SphereGeometry(w * 0.34, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, h, z));
      const toward = Math.abs(x) > Math.abs(z) ? "x" : "z";
      for (let wy = 3; wy < h - 1; wy += 3) {
        for (let k = -1; k <= 1; k++) {
          if (Math.random() < 0.4) continue;
          const g = new THREE.PlaneGeometry(0.9, 1.2);
          if (toward === "x") {
            g.rotateY(x > 0 ? -Math.PI / 2 : Math.PI / 2);
            g.translate(x - Math.sign(x) * (w / 2 + 0.05), wy, z + (k * d) / 3.4);
          } else {
            g.rotateY(z > 0 ? Math.PI : 0);
            g.translate(x + (k * w) / 3.4, wy, z - Math.sign(z) * (d / 2 + 0.05));
          }
          windows.push(g);
        }
      }
    }
    groups.forEach((geos, i) => {
      if (!geos.length) return;
      const m = mergeGeometries(geos)!;
      geos.forEach((g) => g.dispose());
      this.baseMesh(m, mats[i], false, false);
    });
    const wm = mergeGeometries(windows)!;
    windows.forEach((g) => g.dispose());
    this.baseMesh(wm, this.windowMat, false, false);
  }

  // ───────────────────────────── per-map scenery ─────────────────────────────

  private mapMesh(geo: THREE.BufferGeometry, mat: THREE.Material, cast = true, receive = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = receive;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    this.mapGroup.add(m);
    this.mapGeos.push(geo);
    return m;
  }

  private clearMap() {
    for (const g of this.mapGeos) g.dispose();
    this.mapGeos = [];
    for (const d of this.mapDisposables) d.dispose();
    this.mapDisposables = [];
    this.lamps = [];
    for (const m of [...this.mapGroup.children]) this.mapGroup.remove(m);
    this.mapGroup.clear();
  }

  /** Builds the blockout for the chosen map (rebuilds nothing else). */
  setMap(map: MapDef) {
    this.clearMap();
    this.map = map;

    // paved floors + site floors
    const plane = (x1: number, z1: number, x2: number, z2: number, y: number, mat: THREE.Material, tile: number) => {
      const w = x2 - x1, d = z2 - z1;
      const g = new THREE.PlaneGeometry(w, d);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * d) / tile);
      g.rotateX(-Math.PI / 2);
      g.translate((x1 + x2) / 2, y, (z1 + z2) / 2);
      this.mapMesh(g, mat, false, true);
    };
    for (const [x1, z1, x2, z2] of map.floors) plane(x1, z1, x2, z2, 0.007, this.mats.path, 5);
    for (const s of Object.values(map.sites)) plane(s.x1 - 1, s.z1 - 0.5, s.x2 + 1, s.z2 + 0.5, 0.012, this.mats.site, 3);
    for (const [id, s] of Object.entries(map.sites)) {
      const tex = letterTexture(id, "#e0572f", true);
      const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, opacity: 0.68, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
      this.mapDisposables.push(tex, mat);
      const g = new THREE.PlaneGeometry(6, 6);
      g.rotateX(-Math.PI / 2);
      g.translate(s.x - (id === "A" ? 2.6 : -2.6), 0.02, s.z + 2.5);
      this.mapMesh(g, mat, false, true);
    }

    // structures, merged per material
    const groups = new Map<MatKind, THREE.BufferGeometry[]>();
    const add = (mat: MatKind, g: THREE.BufferGeometry) => {
      if (!groups.has(mat)) groups.set(mat, []);
      groups.get(mat)!.push(g);
    };
    for (const b of map.boxes) {
      add(b.mat, boxGeometry(b, TILE[b.mat]));
      // cap stones along the top of tall walls and buildings (not for toy bricks or roofs)
      const big = b.y === 0 && b.h >= 3.5 && !isLego(b.mat) && b.mat !== "crate" && b.mat !== "roof" && b.mat !== "sandbag";
      if (big && b.h >= 4) add("trim", boxGeometry({ ...b, x1: b.x1 - 0.12, x2: b.x2 + 0.12, z1: b.z1 - 0.12, z2: b.z2 + 0.12, y: b.h - 0.02, h: 0.28 }, TILE.trim));
      if (b.y === 0 && b.h >= 2.4) add("trim", boxGeometry({ ...b, x1: b.x1 - 0.05, x2: b.x2 + 0.05, z1: b.z1 - 0.05, z2: b.z2 + 0.05, y: 0, h: 0.35 }, TILE.trim));
    }
    for (const [kind, geos] of groups) {
      const merged = mergeGeometries(geos, false)!;
      geos.forEach((g) => g.dispose());
      this.mapMesh(merged, this.mats.materials[kind]);
    }

    // barrels
    if (map.barrels.length) {
      const barrelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.55 });
      this.mapDisposables.push(barrelMat);
      const geos: THREE.BufferGeometry[] = [];
      const paint = (g: THREE.BufferGeometry, hex: number) => {
        const c = new THREE.Color(hex);
        const n = g.attributes.position.count;
        const arr = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
        g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
        return g;
      };
      for (const b of map.barrels) {
        geos.push(paint(new THREE.CylinderGeometry(0.36, 0.36, 1.12, 18).translate(b.x, 0.56, b.z), b.color));
        for (const y of [0.04, 0.38, 0.76, 1.1]) geos.push(paint(new THREE.CylinderGeometry(0.385, 0.385, 0.05, 18).translate(b.x, y, b.z), 0x3a3a3a));
      }
      const merged = mergeGeometries(geos, false)!;
      geos.forEach((g) => g.dispose());
      this.mapMesh(merged, barrelMat);
    }

    // awnings
    const cloth = [0x9b3b2e, 0x2f6170, 0xb8863a];
    for (const [x, z, y, ci] of map.awnings ?? []) {
      const mat = new THREE.MeshStandardMaterial({ color: cloth[ci % 3], roughness: 0.95, side: THREE.DoubleSide });
      this.mapDisposables.push(mat);
      const g = new THREE.BoxGeometry(1.0, 0.05, 2.4);
      g.rotateZ(x < 0 ? -0.35 : 0.35);
      g.translate(x, y, z);
      this.mapMesh(g, mat);
    }

    // painted signs
    for (const sg of map.signs ?? []) {
      const tex = letterTexture(sg.text, sg.text.length > 1 ? "#f2e6c9" : "#d9532c", sg.text.length === 1);
      const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
      this.mapDisposables.push(tex, mat);
      const g = new THREE.PlaneGeometry(sg.size, sg.size);
      g.rotateY(sg.ry);
      g.translate(sg.x, sg.y, sg.z);
      this.mapMesh(g, mat, false, true);
    }

    // windows (plane + sill + lintel)
    if (map.windows.length) {
      const panes: THREE.BufferGeometry[] = [];
      const frames: THREE.BufferGeometry[] = [];
      for (const w of map.windows) {
        const ry = w.face === "px" ? Math.PI / 2 : w.face === "nx" ? -Math.PI / 2 : w.face === "pz" ? 0 : Math.PI;
        const nx = w.face === "px" ? 1 : w.face === "nx" ? -1 : 0;
        const nz = w.face === "pz" ? 1 : w.face === "nz" ? -1 : 0;
        const g = new THREE.PlaneGeometry(1.1, 1.35);
        g.rotateY(ry);
        g.translate(w.x + nx * 0.03, w.y, w.z + nz * 0.03);
        panes.push(g);
        for (const [h, len, off, dy] of [[0.1, 1.35, 0.09, -0.74], [0.14, 1.35, 0.05, 0.76]] as const) {
          const f = new THREE.BoxGeometry(len, h, off > 0.06 ? 0.22 : 0.12);
          f.rotateY(ry);
          f.translate(w.x + nx * off, w.y + dy, w.z + nz * off);
          frames.push(f);
        }
      }
      const p = mergeGeometries(panes)!;
      const f = mergeGeometries(frames)!;
      [...panes, ...frames].forEach((g) => g.dispose());
      this.mapMesh(p, this.windowMat, false, true);
      this.mapMesh(f, this.mats.materials.trim, false, true);
    }

    // lamps + point lights
    if (map.lamps.length) {
      const bulbs: THREE.BufferGeometry[] = [];
      const posts: THREE.BufferGeometry[] = [];
      map.lamps.forEach((l, i) => {
        bulbs.push(new THREE.BoxGeometry(0.34, 0.12, 0.34).translate(l.x, l.y + 0.08, l.z));
        posts.push(new THREE.BoxGeometry(0.46, 0.07, 0.46).translate(l.x, l.y + 0.17, l.z));
        if (l.post) posts.push(new THREE.CylinderGeometry(0.06, 0.09, l.y + 0.2, 8).translate(l.x + 0.3, (l.y + 0.2) / 2, l.z));
        if (i < this.lampBudget) {
          const light = new THREE.PointLight(0xffc27a, 10, 17, 1.6);
          light.position.set(l.x, l.y - 0.15, l.z);
          this.mapGroup.add(light);
          this.lamps.push(light);
        }
      });
      const b = mergeGeometries(bulbs)!;
      const p = mergeGeometries(posts)!;
      [...bulbs, ...posts].forEach((g) => g.dispose());
      this.mapMesh(b, this.bulbs, false, false);
      const metal = new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.5, metalness: 0.7 });
      this.mapDisposables.push(metal);
      this.mapMesh(p, metal, true, false);
    }
  }

  setQuality(q: Quality) {
    this.lampBudget = q === "low" ? 3 : q === "medium" ? 5 : 8;
    const size = q === "high" ? 4096 : q === "medium" ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }

  setTimeOfDay(tod: TimeOfDay) {
    this.timeOfDay = tod;
    const p = PRESETS[tod];
    const u = this.skyMat.uniforms;
    u.top.value.set(p.top);
    u.horizon.value.set(p.horizon);
    u.ground.value.set(p.ground);
    u.cloud.value.set(p.cloud);
    u.cloudAmt.value = p.cloudAmt;
    u.stars.value = p.stars;
    u.sunColor.value.set(p.sun);
    this.sunDir.set(...p.sunDir).normalize();
    this.sun.position.copy(this.sunDir).multiplyScalar(80);
    this.sun.color.set(p.sun);
    this.sun.intensity = p.sunInt;
    this.hemi.color.set(p.hemiSky);
    this.hemi.groundColor.set(p.hemiGround);
    this.hemi.intensity = p.hemiInt;
    this.scene.fog = new THREE.Fog(p.fog, p.fogNear, p.fogFar);
    for (const l of this.lamps) l.intensity = p.lamp;
    this.windowMat.emissiveIntensity = p.lit ? 0.85 : 0;
    this.renderer.toneMappingExposure = p.exposure;

    // Image based lighting from the sky
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(this.sky.geometry, this.skyMat);
    envScene.add(envSky);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(200, 24), new THREE.MeshBasicMaterial({ color: p.hemiGround }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -8;
    envScene.add(floor);
    this.envRT?.dispose();
    this.envRT = pmrem.fromScene(envScene, 0.02, 0.1, 1000);
    floor.geometry.dispose();
    (floor.material as THREE.Material).dispose();
    pmrem.dispose();
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = p.env;
  }

  dispose() {
    this.clearMap();
    this.shared.forEach((d) => d.dispose());
    this.baseGeos.forEach((g) => g.dispose());
    this.mats.dispose();
    this.envRT?.dispose();
    this.sky.geometry.dispose();
    this.sun.shadow.map?.dispose();
  }
}
