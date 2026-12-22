import * as THREE from "three";
import type { Surface } from "./collision";
import { rand } from "./math";
import { bulletHole, softDot } from "./textures";

interface Emit {
  x: number; y: number; z: number;
  vx?: number; vy?: number; vz?: number;
  color: [number, number, number];
  size: number;
  grow?: number;
  life: number;
  alpha?: number;
  gravity?: number;
  drag?: number;
}

const VERT = /* glsl */ `
attribute float psize; attribute float palpha; attribute vec3 pcolor;
varying vec3 vColor; varying float vAlpha;
uniform float uScale;
void main() {
  vColor = pcolor; vAlpha = palpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min(psize * uScale / max(0.15, -mv.z), 700.0);
}`;
const FRAG = /* glsl */ `
uniform sampler2D map;
varying vec3 vColor; varying float vAlpha;
void main() {
  float a = texture2D(map, gl_PointCoord).a * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

class Particles {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  private alpha: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private max: Float32Array;
  private grow: Float32Array;
  private grav: Float32Array;
  private drag: Float32Array;
  private a0: Float32Array;
  private next = 0;

  constructor(private count: number, map: THREE.Texture, additive: boolean) {
    this.pos = new Float32Array(count * 3);
    this.col = new Float32Array(count * 3);
    this.size = new Float32Array(count);
    this.alpha = new Float32Array(count);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.max = new Float32Array(count);
    this.grow = new Float32Array(count);
    this.grav = new Float32Array(count);
    this.drag = new Float32Array(count);
    this.a0 = new Float32Array(count);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("pcolor", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("psize", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("palpha", new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { map: { value: map }, uScale: { value: 600 } },
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    const vp = new THREE.Vector4();
    this.points.onBeforeRender = (renderer, _scene, camera) => {
      renderer.getCurrentViewport(vp);
      const fov = (camera as THREE.PerspectiveCamera).fov;
      mat.uniforms.uScale.value = vp.w / (2 * Math.tan((fov * Math.PI) / 360));
      mat.uniformsNeedUpdate = true;
    };
  }

  emit(e: Emit) {
    const i = this.next;
    this.next = (this.next + 1) % this.count;
    this.pos.set([e.x, e.y, e.z], i * 3);
    this.vel.set([e.vx ?? 0, e.vy ?? 0, e.vz ?? 0], i * 3);
    this.col.set(e.color, i * 3);
    this.size[i] = e.size;
    this.grow[i] = e.grow ?? 0;
    this.life[i] = e.life;
    this.max[i] = e.life;
    this.a0[i] = e.alpha ?? 1;
    this.alpha[i] = this.a0[i];
    this.grav[i] = e.gravity ?? 0;
    this.drag[i] = e.drag ?? 0;
  }

  update(dt: number) {
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.alpha[i] = 0;
        this.size[i] = 0;
        continue;
      }
      const k = Math.exp(-this.drag[i] * dt);
      const j = i * 3;
      this.vel[j] *= k;
      this.vel[j + 1] = this.vel[j + 1] * k - this.grav[i] * dt;
      this.vel[j + 2] *= k;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      if (this.pos[j + 1] < 0.02 && this.grav[i] > 0) {
        this.pos[j + 1] = 0.02;
        this.vel[j] *= 0.5;
        this.vel[j + 1] *= -0.25;
        this.vel[j + 2] *= 0.5;
      }
      this.size[i] += this.grow[i] * dt;
      const f = this.life[i] / this.max[i];
      this.alpha[i] = this.a0[i] * Math.min(1, f * 2.2);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.pcolor.needsUpdate = true;
    g.attributes.psize.needsUpdate = true;
    g.attributes.palpha.needsUpdate = true;
  }

  clear() {
    this.life.fill(0);
    this.alpha.fill(0);
    this.size.fill(0);
  }

  dispose() {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}

interface Tracer {
  mesh: THREE.Mesh;
  life: number;
}

interface Casing {
  p: THREE.Vector3;
  v: THREE.Vector3;
  r: THREE.Euler;
  w: number;
  life: number;
  floor: number;
}

const DECALS = 180;
const CASINGS = 50;

export class Effects {
  private group = new THREE.Group();
  private glow: Particles;
  private soft: Particles;
  private dot: THREE.Texture;
  private holeTex: THREE.Texture;
  private decals: THREE.InstancedMesh;
  private decalNext = 0;
  private tracers: Tracer[] = [];
  private tracerNext = 0;
  private casingMesh: THREE.InstancedMesh;
  private casings: Casing[] = [];
  private casingNext = 0;
  private lights: { l: THREE.PointLight; life: number; max: number; base: number }[] = [];
  private dummy = new THREE.Object3D();
  private zero = new THREE.Matrix4().makeScale(0, 0, 0);
  private aimDir = new THREE.Vector3();
  /** camera positions, so incoming tracers never fill the screen */
  viewers: THREE.Vector3[] = [];

  constructor(private scene: THREE.Scene) {
    this.dot = softDot();
    this.holeTex = bulletHole();
    this.glow = new Particles(700, this.dot, true);
    this.soft = new Particles(700, this.dot, false);

    const decalMat = new THREE.MeshBasicMaterial({
      map: this.holeTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, toneMapped: true,
    });
    this.decals = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), decalMat, DECALS);
    this.decals.frustumCulled = false;

    const casingMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.3, metalness: 0.9 });
    this.casingMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.009, 0.009, 0.04, 6).rotateX(Math.PI / 2), casingMat, CASINGS);
    this.casingMesh.frustumCulled = false;
    for (let i = 0; i < CASINGS; i++) this.casings.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: 0, life: 0, floor: 0 });

    const tracerGeo = new THREE.CylinderGeometry(0.01, 0.01, 1, 4, 1, true).rotateX(Math.PI / 2);
    for (let i = 0; i < 70; i++) {
      const m = new THREE.Mesh(
        tracerGeo,
        new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.1, 0.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      m.visible = false;
      m.frustumCulled = false;
      this.group.add(m);
      this.tracers.push({ mesh: m, life: 0 });
    }
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffa850, 0, 12, 1.8);
      l.position.set(0, -10, 0);
      this.group.add(l);
      this.lights.push({ l, life: 0, max: 1, base: 0 });
    }
    this.group.add(this.glow.points, this.soft.points, this.decals, this.casingMesh);
    this.scene.add(this.group);
    this.clear();
  }

  flash(pos: THREE.Vector3, intensity: number, duration: number, color = 0xffa850, distance = 12) {
    let slot = this.lights[0];
    for (const s of this.lights) if (s.life < slot.life) slot = s;
    slot.l.position.copy(pos);
    slot.l.color.set(color);
    slot.l.distance = distance;
    slot.base = intensity;
    slot.life = slot.max = duration;
  }

  muzzle(pos: THREE.Vector3, dir: THREE.Vector3, big: boolean) {
    const s = big ? 1.6 : 1;
    this.glow.emit({ x: pos.x, y: pos.y, z: pos.z, color: [4, 2.4, 0.8], size: 0.32 * s, life: 0.05 });
    for (let i = 0; i < 3; i++) {
      this.glow.emit({
        x: pos.x, y: pos.y, z: pos.z,
        vx: dir.x * rand(3, 9) + rand(-1, 1), vy: dir.y * rand(3, 9) + rand(-1, 1), vz: dir.z * rand(3, 9) + rand(-1, 1),
        color: [3.5, 1.7, 0.4], size: 0.05, life: rand(0.04, 0.1), drag: 6,
      });
    }
    if (Math.random() < 0.5) {
      this.soft.emit({ x: pos.x, y: pos.y, z: pos.z, vx: dir.x, vy: 0.4, vz: dir.z, color: [0.55, 0.53, 0.5], size: 0.12, grow: 0.7, life: 0.55, alpha: 0.18, drag: 2 });
    }
    this.flash(pos, big ? 22 : 12, 0.06);
  }

  tracer(from: THREE.Vector3, to: THREE.Vector3) {
    const dir = this.aimDir.copy(to).sub(from);
    let len = dir.length();
    if (len < 0.3) return;
    dir.divideScalar(len);
    const R = 3.5;
    for (const v of this.viewers) {
      if (from.distanceToSquared(v) < R * R) continue; // leaving this viewer's own muzzle
      const ox = from.x - v.x, oy = from.y - v.y, oz = from.z - v.z;
      const b = ox * dir.x + oy * dir.y + oz * dir.z;
      const disc = b * b - (ox * ox + oy * oy + oz * oz - R * R);
      if (disc < 0) continue;
      const t = -b - Math.sqrt(disc);
      if (t > 0 && t < len) len = t;
    }
    if (len < 0.5) return;
    const t = this.tracers[this.tracerNext];
    this.tracerNext = (this.tracerNext + 1) % this.tracers.length;
    t.mesh.position.copy(from).addScaledVector(dir, len / 2);
    t.mesh.lookAt(t.mesh.position.x + dir.x, t.mesh.position.y + dir.y, t.mesh.position.z + dir.z);
    t.mesh.scale.set(1, 1, len);
    t.mesh.visible = true;
    t.life = 0.07;
  }

  decal(x: number, y: number, z: number, nx: number, ny: number, nz: number, size: number) {
    const d = this.dummy;
    d.position.set(x + nx * 0.008, y + ny * 0.008, z + nz * 0.008);
    d.lookAt(x + nx, y + ny, z + nz);
    d.rotateZ(Math.random() * Math.PI * 2);
    d.scale.set(size, size, size);
    d.updateMatrix();
    this.decals.setMatrixAt(this.decalNext, d.matrix);
    this.decalNext = (this.decalNext + 1) % DECALS;
    this.decals.instanceMatrix.needsUpdate = true;
  }

  impact(x: number, y: number, z: number, nx: number, ny: number, nz: number, surface: Surface) {
    this.decal(x, y, z, nx, ny, nz, surface === "metal" ? 0.09 : 0.13);
    const dust: [number, number, number] =
      surface === "wood" ? [0.3, 0.18, 0.08] : surface === "metal" ? [0.25, 0.25, 0.27] : surface === "sand" ? [0.55, 0.42, 0.25] : [0.55, 0.48, 0.38];
    for (let i = 0; i < 5; i++) {
      this.soft.emit({
        x, y, z, vx: nx * rand(0.4, 1.8) + rand(-0.5, 0.5), vy: ny * rand(0.4, 1.8) + rand(-0.2, 0.8), vz: nz * rand(0.4, 1.8) + rand(-0.5, 0.5),
        color: dust, size: rand(0.08, 0.18), grow: 0.5, life: rand(0.35, 0.8), alpha: 0.55, drag: 3, gravity: 0.6,
      });
    }
    const sparks = surface === "metal" ? 10 : surface === "stone" ? 3 : 1;
    for (let i = 0; i < sparks; i++) {
      this.glow.emit({
        x, y, z, vx: nx * rand(2, 6) + rand(-3, 3), vy: ny * rand(2, 6) + rand(-1, 4), vz: nz * rand(2, 6) + rand(-3, 3),
        color: [4, 2.4, 0.8], size: 0.035, life: rand(0.08, 0.3), gravity: 12,
      });
    }
  }

  blood(p: THREE.Vector3, dx: number, dy: number, dz: number, head: boolean) {
    const n = head ? 16 : 9;
    for (let i = 0; i < n; i++) {
      this.soft.emit({
        x: p.x, y: p.y, z: p.z,
        vx: dx * rand(0.5, 3) + rand(-1, 1), vy: dy * rand(0.5, 3) + rand(-0.4, 1.4), vz: dz * rand(0.5, 3) + rand(-1, 1),
        color: [0.32, 0.01, 0.01], size: rand(0.05, head ? 0.16 : 0.11), grow: 0.12, life: rand(0.25, 0.55), alpha: 0.85, gravity: 6, drag: 2,
      });
    }
  }

  casing(pos: THREE.Vector3, right: THREE.Vector3, floor: number) {
    const c = this.casings[this.casingNext];
    this.casingNext = (this.casingNext + 1) % CASINGS;
    c.p.copy(pos);
    c.v.copy(right).multiplyScalar(rand(1.4, 2.4));
    c.v.y = rand(1.2, 2.4);
    c.r.set(rand(0, 6), rand(0, 6), rand(0, 6));
    c.w = rand(8, 18);
    c.life = 4;
    c.floor = floor + 0.012;
  }

  explosion(pos: THREE.Vector3, scale = 1) {
    this.flash(pos.clone().add(new THREE.Vector3(0, 1, 0)), 160 * scale, 0.35, 0xff8830, 30 * scale);
    for (let i = 0; i < 70 * scale; i++) {
      const a = rand(0, Math.PI * 2), e = rand(-0.2, 1.3), s = rand(1.5, 9) * scale;
      this.glow.emit({
        x: pos.x, y: pos.y + 0.3, z: pos.z, vx: Math.cos(a) * Math.cos(e) * s, vy: Math.sin(e) * s, vz: Math.sin(a) * Math.cos(e) * s,
        color: [3.5, rand(1, 2), 0.25], size: rand(0.5, 1.3) * scale, grow: 1.4, life: rand(0.18, 0.55), alpha: 0.9, drag: 5,
      });
    }
    for (let i = 0; i < 50 * scale; i++) {
      const a = rand(0, Math.PI * 2), s = rand(0.3, 3.5) * scale;
      const g = rand(0.08, 0.22);
      this.soft.emit({
        x: pos.x + rand(-0.6, 0.6), y: pos.y + rand(0.35, 1.4), z: pos.z + rand(-0.6, 0.6), vx: Math.cos(a) * s, vy: rand(0.4, 3), vz: Math.sin(a) * s,
        color: [g, g * 0.95, g * 0.9], size: rand(0.9, 1.9) * scale, grow: 1.3, life: rand(1.4, 3.2), alpha: 0.6, drag: 1.5,
      });
    }
    for (let i = 0; i < 60; i++) {
      this.glow.emit({
        x: pos.x, y: pos.y + 0.2, z: pos.z, vx: rand(-14, 14) * scale, vy: rand(2, 13), vz: rand(-14, 14) * scale,
        color: [4, 2, 0.5], size: 0.07, life: rand(0.3, 1.1), gravity: 14, drag: 0.8,
      });
    }
    this.decal(pos.x, 0.015, pos.z, 0, 1, 0, 3.4 * scale);
  }

  sparkle(x: number, y: number, z: number, color: [number, number, number]) {
    this.glow.emit({ x, y, z, color, size: 0.28, life: 0.12 });
  }

  /** white burst and a short flare for a flashbang */
  flashBang(pos: THREE.Vector3) {
    this.flash(pos, 70, 0.3, 0xffffff, 26);
    for (let i = 0; i < 24; i++) {
      const a = rand(0, Math.PI * 2), s = rand(1, 5);
      this.glow.emit({ x: pos.x, y: pos.y + 0.3, z: pos.z, vx: Math.cos(a) * s, vy: rand(0, 2), vz: Math.sin(a) * s, color: [3, 3, 3], size: rand(0.4, 0.9), grow: 1.2, life: rand(0.15, 0.4), alpha: 0.9, drag: 4 });
    }
  }

  /** the pop of a smoke grenade: a dense grey cloud that then spreads out */
  smokeBurst(pos: THREE.Vector3) {
    for (let i = 0; i < 46; i++) {
      const a = rand(0, Math.PI * 2), s = rand(0.5, 3.5);
      const g = rand(0.42, 0.6);
      this.soft.emit({
        x: pos.x, y: pos.y + 0.3, z: pos.z, vx: Math.cos(a) * s, vy: rand(0.2, 1.4), vz: Math.sin(a) * s,
        color: [g, g * 1.02, g * 1.06], size: rand(1.1, 2.2), grow: 1.3, life: rand(2.4, 3.6), alpha: 0.55, drag: 1.6,
      });
    }
  }

  /** keeps a smoke cloud alive: a few slow puffs inside its radius */
  smokeCloud(pos: THREE.Vector3) {
    for (let i = 0; i < 2; i++) {
      const a = rand(0, Math.PI * 2), r = rand(0, 2.2);
      const g = rand(0.5, 0.62);
      this.soft.emit({
        x: pos.x + Math.cos(a) * r, y: pos.y + rand(0.2, 1.8), z: pos.z + Math.sin(a) * r, vx: rand(-0.2, 0.2), vy: rand(0, 0.25), vz: rand(-0.2, 0.2),
        color: [g, g * 1.02, g * 1.06], size: rand(1.2, 1.8), grow: 0.5, life: rand(2.6, 3.4), alpha: 0.32, drag: 0.8,
      });
    }
  }

  /** the flash of an incendiary grenade and the start of a burning patch */
  fireBurst(pos: THREE.Vector3) {
    for (let i = 0; i < 30; i++) {
      const a = rand(0, Math.PI * 2), s = rand(0.5, 3);
      this.glow.emit({ x: pos.x, y: pos.y + 0.2, z: pos.z, vx: Math.cos(a) * s, vy: rand(1, 3), vz: Math.sin(a) * s, color: [3.2, 1.3, 0.35], size: rand(0.3, 0.6), grow: 0.8, life: rand(0.3, 0.7), alpha: 0.9, drag: 2, gravity: -1.5 });
    }
    this.decal(pos.x, 0.02, pos.z, 0, 1, 0, 2.6);
  }

  /** flames licking up from a burning patch */
  fireFlames(pos: THREE.Vector3) {
    for (let i = 0; i < 3; i++) {
      this.glow.emit({
        x: pos.x + rand(-1.6, 1.6), y: pos.y + 0.1, z: pos.z + rand(-1.6, 1.6), vx: rand(-0.3, 0.3), vy: rand(1.2, 2.4), vz: rand(-0.3, 0.3),
        color: [2.6 + Math.random(), 0.9 + Math.random() * 0.6, 0.2], size: rand(0.35, 0.7), grow: -0.3, life: rand(0.35, 0.7), alpha: 0.85, drag: 1.2, gravity: -1.2,
      });
    }
    if (Math.random() < 0.5) {
      this.soft.emit({ x: pos.x + rand(-1, 1), y: pos.y + 0.5, z: pos.z + rand(-1, 1), vx: 0, vy: rand(0.6, 1.2), vz: 0, color: [0.2, 0.18, 0.16], size: rand(0.8, 1.2), grow: 0.9, life: 1.6, alpha: 0.35, drag: 1 });
    }
  }

  update(dt: number) {
    this.glow.update(dt);
    this.soft.update(dt);
    for (const t of this.tracers) {
      if (!t.mesh.visible) continue;
      t.life -= dt;
      (t.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, t.life / 0.07) * 0.75;
      if (t.life <= 0) t.mesh.visible = false;
    }
    for (const s of this.lights) {
      if (s.life > 0) {
        s.life -= dt;
        s.l.intensity = s.base * Math.max(0, s.life / s.max);
      } else s.l.intensity = 0;
    }
    const d = this.dummy;
    for (let i = 0; i < CASINGS; i++) {
      const c = this.casings[i];
      if (c.life <= 0) continue;
      c.life -= dt;
      if (c.p.y > c.floor || c.v.y > 0) {
        c.v.y -= 9.81 * dt;
        c.p.addScaledVector(c.v, dt);
        c.r.x += c.w * dt;
        c.r.y += c.w * 0.6 * dt;
        if (c.p.y <= c.floor) {
          c.p.y = c.floor;
          c.v.y *= -0.35;
          c.v.x *= 0.5;
          c.v.z *= 0.5;
          c.w *= 0.4;
          if (Math.abs(c.v.y) < 0.4) {
            c.v.set(0, 0, 0);
            c.r.x = 0;
          }
        }
      }
      if (c.life <= 0) this.casingMesh.setMatrixAt(i, this.zero);
      else {
        d.position.copy(c.p);
        d.rotation.copy(c.r);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        this.casingMesh.setMatrixAt(i, d.matrix);
      }
    }
    this.casingMesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.glow.clear();
    this.soft.clear();
    for (let i = 0; i < DECALS; i++) this.decals.setMatrixAt(i, this.zero);
    this.decals.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < CASINGS; i++) {
      this.casings[i].life = 0;
      this.casingMesh.setMatrixAt(i, this.zero);
    }
    this.casingMesh.instanceMatrix.needsUpdate = true;
    for (const t of this.tracers) t.mesh.visible = false;
    for (const s of this.lights) s.life = 0;
  }

  dispose() {
    this.scene.remove(this.group);
    this.glow.dispose();
    this.soft.dispose();
    this.decals.geometry.dispose();
    (this.decals.material as THREE.Material).dispose();
    this.casingMesh.geometry.dispose();
    (this.casingMesh.material as THREE.Material).dispose();
    this.tracers[0]?.mesh.geometry.dispose();
    this.tracers.forEach((t) => (t.mesh.material as THREE.Material).dispose());
    this.dot.dispose();
    this.holeTex.dispose();
  }
}
