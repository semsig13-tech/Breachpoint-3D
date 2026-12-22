import * as THREE from "three";
import { clamp, damp, lerp, smooth } from "./math";
import { clothMaterial, gunMaterial, holdType, mergeParts, TEAM_PALETTE, weaponModel, type HeldItem, type HoldType } from "./models";
import { isNade } from "./nades";
import { muzzleStar } from "./textures";
import type { Team, WeaponId } from "./types";

export interface ViewModelState {
  speed: number;
  onGround: boolean;
  lookDX: number;
  lookDY: number;
  reload: number;
  drawLeft: number;
  drawTotal: number;
  zoomed: boolean;
  crouch: number;
}

const BASE: Partial<Record<WeaponId, [number, number, number]>> = {
  knife: [0.18, -0.18, -0.42],
  p9: [0.13, -0.155, -0.46],
  talon: [0.135, -0.165, -0.49],
  viper: [0.16, -0.185, -0.46],
  hornet: [0.16, -0.18, -0.47],
  kestrel: [0.17, -0.195, -0.5],
  sentinel: [0.165, -0.21, -0.49],
  longbow: [0.18, -0.215, -0.49],
};
const NADE_BASE: [number, number, number] = [0.17, -0.2, -0.48];

/** rig height that puts each weapon's sights on the crosshair when aiming */
const ADS_Y: Partial<Record<HeldItem, number>> = {
  p9: -0.085, talon: -0.11, viper: -0.1, hornet: -0.12, kestrel: -0.105, sentinel: -0.115, longbow: -0.12,
};

const armCache = new Map<string, THREE.BufferGeometry>();

function armGeometry(team: Team, hold: HoldType) {
  const key = `${team}-${hold}`;
  const cached = armCache.get(key);
  if (cached) return cached;
  const c = TEAM_PALETTE[team];
  const seg = (from: THREE.Vector3, to: THREE.Vector3, r: number, color: number) => {
    const dir = to.clone().sub(from);
    const g = new THREE.CapsuleGeometry(r, dir.length(), 4, 12);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    const mid = from.clone().add(to).multiplyScalar(0.5);
    g.translate(mid.x, mid.y, mid.z);
    return { g, c: color };
  };
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const hand = (x: number, y: number, z: number, rz = 0) => [
    { g: new THREE.BoxGeometry(0.058, 0.07, 0.085), c: c.glove, r: [0, 0, rz] as [number, number, number], p: [x, y, z] as [number, number, number] },
    { g: new THREE.BoxGeometry(0.066, 0.022, 0.066), c: c.glove, r: [0, 0, rz] as [number, number, number], p: [x, y + 0.03, z - 0.02] as [number, number, number] },
  ];
  const parts = [];
  if (hold === "rifle") {
    parts.push(
      seg(v(0.02, -0.07, 0.1), v(0.09, -0.19, 0.38), 0.036, c.sleeve),
      ...hand(0.012, -0.05, 0.065),
      seg(v(-0.035, -0.035, -0.19), v(-0.2, -0.22, 0.16), 0.034, c.sleeve),
      ...hand(-0.018, -0.012, -0.22, 0.35),
      seg(v(0.075, -0.16, 0.31), v(0.11, -0.22, 0.42), 0.045, c.vest),
      seg(v(0.028, -0.085, 0.125), v(0.038, -0.102, 0.158), 0.04, c.vest),
      seg(v(-0.062, -0.064, -0.14), v(-0.085, -0.09, -0.09), 0.038, c.vest),
    );
  } else if (hold === "pistol") {
    parts.push(
      seg(v(0.012, -0.085, 0.07), v(0.09, -0.21, 0.34), 0.036, c.sleeve),
      ...hand(0.008, -0.055, 0.034),
      seg(v(-0.05, -0.09, 0.07), v(-0.21, -0.22, 0.28), 0.034, c.sleeve),
      ...hand(-0.033, -0.07, 0.028, 0.5),
      seg(v(0.022, -0.105, 0.11), v(0.032, -0.122, 0.145), 0.04, c.vest),
      seg(v(-0.075, -0.11, 0.105), v(-0.098, -0.128, 0.135), 0.038, c.vest),
    );
  } else {
    parts.push(seg(v(0.01, -0.03, 0.09), v(0.12, -0.18, 0.36), 0.038, c.sleeve), ...hand(0, 0.006, 0.03));
  }
  const geo = mergeParts(parts);
  armCache.set(key, geo);
  return geo;
}

/** First person weapon, rendered in its own scene on top of the world. */
export class ViewModel {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.01, 10);
  private rig = new THREE.Group();
  private gun: THREE.Mesh;
  private arms: THREE.Mesh;
  private flash = new THREE.Group();
  private flashMat: THREE.MeshBasicMaterial;
  private hemi = new THREE.HemisphereLight(0xffffff, 0x555555, 1);
  private sun = new THREE.DirectionalLight(0xffffff, 2);
  private flashLight = new THREE.PointLight(0xffa040, 0, 3, 2);
  private id: HeldItem = "p9";
  private kickZ = 0;
  private kickRot = 0;
  private flashT = 0;
  private swayX = 0;
  private swayY = 0;
  private bob = 0;
  private bobAmp = 0;
  private swingT = 1;
  private throwT = 1;
  private shade = 1;
  private ads = 0;

  constructor(private team: Team) {
    this.gun = new THREE.Mesh(weaponModel("p9").geo, gunMaterial);
    this.arms = new THREE.Mesh(armGeometry(team, "pistol"), clothMaterial);
    const tex = muzzleStar();
    this.flashMat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      color: new THREE.Color(2.6, 2.1, 1.4),
    });
    const plane = new THREE.PlaneGeometry(0.2, 0.2);
    const a = new THREE.Mesh(plane, this.flashMat);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.09), this.flashMat);
    b.rotation.y = Math.PI / 2;
    const d = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.26), this.flashMat);
    d.rotation.x = Math.PI / 2;
    this.flash.add(a, b, d);
    this.flash.visible = false;
    this.rig.add(this.gun, this.arms, this.flash, this.flashLight);
    this.scene.add(this.rig, this.hemi, this.sun);
  }

  setTeam(team: Team) {
    this.team = team;
    this.arms.geometry = armGeometry(team, holdType(this.id));
  }

  setWeapon(id: HeldItem) {
    if (id === this.id) return;
    this.id = id;
    this.gun.geometry = weaponModel(id).geo;
    // a grenade sits on top of the fist
    if (isNade(id)) this.gun.position.set(0, 0.07, 0.02);
    else this.gun.position.set(0, 0, 0);
    this.arms.geometry = armGeometry(this.team, holdType(id));
    this.kickZ = this.kickRot = 0;
  }

  fire() {
    const heavy = this.id === "longbow" ? 2.6 : this.id === "talon" ? 1.8 : this.id === "kestrel" ? 1.15 : 0.8;
    this.kickZ = Math.min(0.09, this.kickZ + 0.028 * heavy);
    this.kickRot = Math.min(0.35, this.kickRot + 0.055 * heavy);
    this.flashT = 0.045;
    this.flash.rotation.z = Math.random() * Math.PI;
    this.flash.scale.setScalar((0.7 + Math.random() * 0.5) * (this.id === "longbow" ? 1.5 : this.id === "p9" ? 0.75 : 1));
  }

  swing() {
    this.swingT = 0;
  }

  throwAnim() {
    this.throwT = 0;
  }

  /**
   * World position of the muzzle as seen through the main camera, for tracers.
   * `fovScale` compensates for the viewmodel using a narrower field of view.
   */
  muzzleWorld(mainCamera: THREE.Camera, fovScale: number, out: THREE.Vector3) {
    out.copy(weaponModel(this.id).muzzle).add(this.rig.position);
    out.x *= fovScale;
    out.y *= fovScale;
    return out.applyMatrix4(mainCamera.matrixWorld);
  }

  update(dt: number, s: ViewModelState, cameraQuat: THREE.Quaternion, sunDir: THREE.Vector3, world: { sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; env: THREE.Texture | null; envIntensity: number }, inShadow: boolean) {
    this.scene.environment = world.env;
    this.scene.environmentIntensity = world.envIntensity;
    const inv = cameraQuat.clone().invert();
    this.shade = damp(this.shade, inShadow ? 0.18 : 1, 6, dt);
    this.sun.position.copy(sunDir).applyQuaternion(inv);
    this.sun.color.copy(world.sun.color);
    this.sun.intensity = world.sun.intensity * this.shade * 0.9;
    this.hemi.position.set(0, 1, 0).applyQuaternion(inv);
    this.hemi.color.copy(world.hemi.color);
    this.hemi.groundColor.copy(world.hemi.groundColor);
    this.hemi.intensity = world.hemi.intensity * 1.15;

    const base = isNade(this.id) ? NADE_BASE : BASE[this.id]!;
    this.ads = damp(this.ads, s.zoomed ? 1 : 0, 14, dt);
    this.swayX = damp(this.swayX, clamp(-s.lookDX * 0.9, -0.05, 0.05), 9, dt);
    this.swayY = damp(this.swayY, clamp(s.lookDY * 0.9, -0.04, 0.04), 9, dt);
    this.bobAmp = damp(this.bobAmp, s.onGround ? clamp(s.speed / 5, 0, 1) : 0, 8, dt);
    this.bob += dt * s.speed * 2.1;
    this.kickZ = damp(this.kickZ, 0, 13, dt);
    this.kickRot = damp(this.kickRot, 0, 11, dt);

    // a tactical aim pose: centred, but pushed out and down so it never hides the target
    let x = lerp(base[0], 0.012, this.ads);
    let y = lerp(base[1], (ADS_Y[this.id] ?? -0.13) - 0.022, this.ads);
    let z = base[2] - this.ads * 0.1 + this.kickZ;
    let rx = this.kickRot, ry = 0, rz = 0;

    const calm = 1 - this.ads * 0.8;
    x += Math.cos(this.bob) * 0.009 * this.bobAmp * calm + this.swayX * calm;
    y += -Math.abs(Math.sin(this.bob)) * 0.011 * this.bobAmp * calm + this.swayY * calm - s.crouch * 0.008;
    ry += this.swayX * 1.4;
    rx += this.swayY * 0.8;
    if (!s.onGround) y += 0.012;

    if (s.drawLeft > 0 && s.drawTotal > 0) {
      const k = clamp(s.drawLeft / s.drawTotal, 0, 1);
      y -= k * k * 0.24;
      rx -= k * 0.7;
    }
    if (s.reload >= 0) {
      const p = clamp(s.reload, 0, 1);
      const dip = smooth(Math.min(p / 0.2, (1 - p) / 0.2));
      y -= 0.07 * dip;
      x -= 0.03 * dip;
      rz += 0.55 * dip;
      rx += 0.22 * dip;
      // magazine slap
      const slap = Math.max(0, 1 - Math.abs(p - 0.62) / 0.08);
      y += slap * 0.022;
    }
    if (this.swingT < 1) {
      this.swingT = Math.min(1, this.swingT + dt / 0.32);
      const k = Math.sin(this.swingT * Math.PI);
      x -= k * 0.2;
      z -= k * 0.12;
      ry += k * 0.9;
      rz += k * 0.8;
    }
    if (this.throwT < 1) {
      this.throwT = Math.min(1, this.throwT + dt / 0.45);
      const k = Math.sin(this.throwT * Math.PI);
      y -= k * 0.22;
      rx += k * 0.5;
    }
    if (this.id === "knife") {
      ry += 0.25;
      rz -= 0.2;
      rx += 0.1;
    }
    this.rig.position.set(x, y, z);
    this.rig.rotation.set(rx, ry, rz);

    this.flashT -= dt;
    const muzzle = weaponModel(this.id).muzzle;
    this.flash.position.copy(muzzle);
    this.flashLight.position.copy(muzzle);
    this.flash.visible = this.flashT > 0;
    this.flashLight.intensity = this.flashT > 0 ? 2.2 : 0;
  }

  dispose() {
    this.flashMat.map?.dispose();
    this.flashMat.dispose();
    this.flash.children.forEach((c) => (c as THREE.Mesh).geometry.dispose());
  }
}
